"""学习工作台的文件、任务和判题规则。每个命令或请求在 locked 里读改写一次。"""
from __future__ import annotations

import hashlib
import json
import os
import re
import secrets
import stat
import time
from contextlib import contextmanager
from datetime import date, datetime, timedelta
from functools import cached_property
from pathlib import Path

TEMPLATE = Path(__file__).resolve().parent.parent / 'assets/workbench.html'
ARC = '.local/arc'
INDEX = '.local/answers/index.jsonl'
STATUS = {'☑': 'mastered', '待复验': 'pending', '⚠': 'misconceived', '☐': 'untested'}
TITLE = re.compile(r'^###\s+(D-\d{3,})\s+(.*)（([^（）]+)）\s*$')
STAR = re.compile(r'^\|\s*(D-\d{3,})\s*\|\s*(.*?)\s*\|\s*$')
GAP = re.compile(r'^- (.+?)(?: \[(D-\d{3,})\])? @ (\S+) · (问答|对局（认输）|对局|手动)(?: · (.+))?$')
TYPES = {'choice': '选择题', 'fill': '填空题', 'essay': '简答题'}
CLIENTS = {
    'claude': dict(id='claude', label='Claude', prefix='/', mode='auto'),
    'codex': dict(id='codex', label='Codex', prefix='$', mode='manual'),
    'agy': dict(id='agy', label='AGY', prefix='/', mode='auto'),
    'agent': dict(id='agent', label='助手', prefix='/', mode='auto'),
}
SESSION_VARS = {'agy': 'ANTIGRAVITY_CONVERSATION_ID', 'codex': 'CODEX_THREAD_ID', 'claude': 'CLAUDE_CODE_SESSION_ID'}


class Error(Exception):
    def __init__(self, msg, code='bad'):
        super().__init__(msg)
        self.code = code


class WaiterReplaced(Exception):
    pass


def check(condition, msg, code='bad'):
    if not condition:
        raise Error(msg, code)


def text(s):
    return isinstance(s, str) and s.strip()


def now():
    return datetime.now().astimezone().isoformat(timespec='milliseconds')


def today():
    return date.today().isoformat()


def valid_date(day):
    try:
        return isinstance(day, str) and date.fromisoformat(day).isoformat() == day
    except ValueError:
        return False


def dumps(data):
    return json.dumps(data, ensure_ascii=False, separators=(',', ':'))


def digest(s):
    return hashlib.sha256(s.encode()).hexdigest()


def detect_client(explicit=None, env=None):
    env = os.environ if env is None else env
    client = explicit if explicit is not None else (env.get('ARC_CLIENT') or None)
    if client is None:
        hits = [key for key, var in SESSION_VARS.items() if env.get(var)]
        if not hits:
            if env.get('ANTIGRAVITY_AGENT'):
                hits.append('agy')
            if env.get('CLAUDECODE') or env.get('CLAUDE_CODE_ENTRYPOINT'):
                hits.append('claude')
        if not hits:
            return None
        check(len(hits) == 1, '检测到多个客户端，请传入 --client <claude|codex|agy>', 'usage')
        client = hits[0]
    check(client in CLIENTS, '请用 --client 或 ARC_CLIENT 指定 claude、codex、agy 或 agent', 'usage')
    val = env.get(SESSION_VARS[client]) if client in SESSION_VARS else None
    return dict(client=client, mode=CLIENTS[client]['mode'], session=digest(client + ':' + val)[:16] if val else None)


def owner_matches(owner, caller):
    if not owner:
        return True
    if caller is None:
        return owner.get('client') == 'agent' and not owner.get('session')
    return caller['client'] == owner.get('client') and (not owner.get('session') or caller.get('session') == owner['session'])


def pick(obj, names):
    return {k: obj.get(k) for k in names.split()}


def one_line(s):
    return ' '.join(s.splitlines()).strip()


def md(s):
    # 学生可以粘贴整篇笔记，不能把其中的标题或结论当成下一轮的分隔符。
    return re.sub(r'(?m)^([ \t]*)(?=#|<!--|\*\*|- (?:日期|来源|状态)：)', r'\1\\', s.replace('\r\n', '\n').replace('\r', '\n'))


def normalize(s):
    s = ''.join(chr(ord(c) - 0xfee0) if '！' <= c <= '～' else c for c in s)
    s = re.sub(r'[\s$*]', '', s)
    # 栈里记左括号的位置，内层分式先替换，外层仍能找到自己的分子和分母。
    stack, pairs = [], {}
    for i, c in enumerate(s):
        if c == '{':
            stack.append(i)
        elif c == '}' and stack:
            pairs[stack.pop()] = i
    out, marks = [], {}
    i = 0
    while i < len(s):
        m = FRAC.match(s, i)
        if m and m.end() in pairs and pairs[m.end()] + 1 in pairs:
            i = m.end()
            end = pairs[i]
            marks.update({i: '(', end: ')/', end + 1: '(', pairs[end + 1]: ')'})
        out.append(marks.get(i, s[i] if s[i] not in '\\{}' else ''))
        i += 1
    return ''.join(out).lower()


FRAC = re.compile(r'\\d?frac')


def atomic(path, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    private = any(p.parts[-2:] == ('.local', 'arc') for p in path.parents)
    mode = 0o600 if private else None
    if not private and path.exists():
        mode = stat.S_IMODE(path.stat().st_mode)
    tmp = path.with_name('.arc-' + secrets.token_hex(12))
    # 新文件交给系统扣掉 umask，不能在多线程服务里临时改整个进程的 umask。
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o666 if mode is None else 0o600)
    try:
        with os.fdopen(fd, 'wb') as f:
            f.write(content.encode())
        if mode is not None:
            tmp.chmod(mode)
        os.replace(tmp, path)
    finally:
        tmp.unlink(missing_ok=True)


def alive(pid):
    if not pid:
        return False
    if os.name == 'nt':
        # Windows 的 kill(pid, 0) 会结束进程，改用只查询的句柄。
        import ctypes
        kernel = ctypes.windll.kernel32
        handle = kernel.OpenProcess(0x100000, False, pid)
        if not handle:
            return False
        try:
            return kernel.WaitForSingleObject(handle, 0) == 258
        finally:
            kernel.CloseHandle(handle)
    try:
        os.kill(pid, 0)
    except (ProcessLookupError, PermissionError):
        return False
    return True


def topics(root):
    return sorted(d.name for d in root.iterdir() if not d.name.startswith('.') and d.is_dir()
                  and ((d / 'concepts.md').is_file() or any((d / 'drills').glob('*.md'))))


@contextmanager
def locked(root, template=TEMPLATE):
    folder = root / ARC
    folder.mkdir(parents=True, exist_ok=True)
    with os.fdopen(os.open(folder / 'lock', os.O_RDWR | os.O_CREAT, 0o600), 'r+b') as lock:
        if os.name == 'nt':
            import msvcrt
            msvcrt.locking(lock.fileno(), msvcrt.LK_LOCK, 1)
        else:
            import fcntl
            fcntl.flock(lock, fcntl.LOCK_EX)
            if stat.S_IMODE(os.fstat(lock.fileno()).st_mode) != 0o600:
                os.fchmod(lock.fileno(), 0o600)
        store = Store(root, template)
        # 多份文件不能一起改名。中断后重放完整文件，不重做追加漏洞、改状态等动作。
        journal = folder / 'pending.json'
        if journal.exists():
            for path, data in json.loads(journal.read_bytes()).items():
                atomic(root / path, data)
            journal.unlink()
        yield store
        if len(store.writes) > 1:
            atomic(journal, dumps(store.writes))
        for path, data in store.writes.items():
            atomic(root / path, data)
        if len(store.writes) > 1:
            journal.unlink()


class Store:
    def __init__(self, root, template):
        self.root, self.template = root, template
        self.writes, self.errors = {}, []

    def write(self, path, value):
        self.writes[str(path)] = value if isinstance(value, str) else dumps(value)

    def read(self, path, default=''):
        if str(path) in self.writes:
            return self.writes[str(path)]
        f = self.root / path
        if not f.is_file():
            return default
        try:
            return f.read_bytes().decode()
        except UnicodeDecodeError as e:
            line = e.object[:e.start].count(b'\n') + 1
            raise Error(f'{path} 第 {line} 行读不出来，请把文件存成 UTF-8', 'file') from e

    def local(self, name):
        path = f'{ARC}/{name}.json'
        try:
            return json.loads(self.read(path, '{}'))
        except json.JSONDecodeError as e:
            raise Error(f'{path} 第 {e.lineno} 行不是完整的 JSON，请检查文件', 'file') from e

    def save(self, name, value):
        self.write(f'{ARC}/{name}.json', value)

    def claim_owner(self, caller):
        caller = caller or dict(client='agent', mode='auto', session=None)
        owner = self.local('owner')
        if owner.get('session') and owner_matches(owner, caller):
            return owner
        owner = dict(pick(caller, 'client mode session'), generation=int(owner.get('generation', 0)) + 1, opened=now())
        self.save('owner', owner)
        self.save('waiter', {})
        for jid, j in self.jobs.items():
            if j['st'] == 'taken':
                j['st'] = 'new'
                j.pop('gen', None)
                j.pop('by', None)
                j.pop('claim', None)
                self.save('jobs/' + jid, j)
        return owner

    def check_owner(self, caller, jid=None, claim=None):
        owner = self.local('owner')
        if not owner_matches(owner, caller):
            client, caller = owner.get('client'), caller or {}
            check(client not in SESSION_VARS or caller.get('session') or caller.get('client', client) != client,
                  f'这条命令没带会话标识，认不出你是不是当前接管工作台的 {CLIENTS.get(client, {}).get("label")}。'
                  f'如果是，换成读得到 {SESSION_VARS.get(client)} 的命令行工具重跑，Codex 用 exec_command，不用 js。'
                  '如果不是，说明工作台已被接管，请停止操作', 'usage')
            raise WaiterReplaced
        if owner and jid is not None:
            j = self.jobs.get(jid)
            if not j or j['st'] == 'done':
                return owner
            if (j['st'] != 'taken' or j.get('gen') != owner.get('generation')
                    or not j.get('claim') or claim != j['claim']):
                raise WaiterReplaced
        return owner

    def client_info(self):
        owner = self.local('owner')
        client = owner.get('client') if isinstance(owner, dict) else None
        return dict(CLIENTS[client] if isinstance(client, str) and client in CLIENTS else CLIENTS['claude'])

    def issue(self, path, line, msg):
        problem = dict(file=str(path), line=line, text=msg)
        if problem not in self.errors:
            self.errors.append(problem)

    def jsonl(self, path):
        for n, line in enumerate(self.read(path).lstrip('\ufeff').splitlines(), 1):
            if not line.strip():
                continue
            try:
                row = json.loads(line)
            except ValueError:
                row = None
            if isinstance(row, dict):
                yield n, row
            else:
                self.issue(path, n, '这一行不是完整的 JSON 对象，先跳过了')

    @cached_property
    def names(self):
        return topics(self.root)

    def topic(self, name):
        check(name in self.names, '找不到这门课，请刷新后重新选课')
        return name

    def records(self, folder):
        ids = [p.stem for p in (self.root / ARC / folder).glob('*.json')]
        ids.sort(key=lambda i: (i[2:10], int(i[11:])), reverse=True)
        return {i: self.local(f'{folder}/{i}') for i in ids}

    @cached_property
    def sessions(self):
        return self.records('sessions')

    @cached_property
    def jobs(self):
        return self.records('jobs')

    def new_id(self, kind):
        prefix = f"{kind}-{today().replace('-', '')}-"
        records = self.jobs if kind == 'j' else self.sessions
        return prefix + str(max((int(i[11:]) for i in records if i.startswith(prefix)), default=0) + 1)

    def start(self, topic, kind, title):
        folder = 'drills' if kind == 'd' else 'concept-sessions'
        stem = f'{topic}/{folder}/{today()}-{title}'
        path, seq = stem + '.md', 1
        while (self.root / path).exists():
            seq += 1
            path = f'{stem}-{seq}.md'
        return dict(id=self.new_id(kind), topic=topic, file=path, date=today(), since=now())

    def record(self, s, body):
        path = s['file']
        old = self.read(path, None)
        if old is not None and digest(old) != s.get('hash'):
            backup = f"{ARC}/backups/{s['id']}-{time.time_ns()}.md"
            self.write(backup, old)
            s['backup'] = backup
        self.write(path, body)
        s['hash'] = digest(body)
        self.save('sessions/' + s['id'], s)

    def concepts(self, topic):
        path = topic + '/concepts.md'
        entries, stars, section = {}, {}, ''
        current = None
        for n, line in enumerate(self.read(path).lstrip('\ufeff').splitlines(), 1):
            if line.startswith('## '):
                section, current = line.rstrip(), None
            elif section == '## 重点对照' and STAR.match(line):
                cid, why = STAR.match(line).groups()
                stars.setdefault(cid, []).append(why)
            elif line.startswith('### '):
                m = TITLE.match(line)
                current = None
                if not m or m[1] in entries:
                    self.issue(path, n, '概念编号重复或标题缺了编号、名称或类型，先跳过了')
                    continue
                cid, name, kind = m.groups()
                current = entries[cid] = dict(id=cid, name=name.strip(), type=kind, line=n, deps=[], points=[],
                                              quote='', src='', star=cid in stars, why='；'.join(stars.get(cid, [])),
                                              date=None, status=None, **{'def': ''})
            elif current and line.startswith('- 状态：'):
                status, sep, day = line[5:].strip().partition(' @ ')
                if (status == '待复验' and valid_date(day)) or (status in ('☐', '⚠', '☑') and not sep):
                    current.update(raw=line[5:].strip(), status=STATUS[status], date=day or None, row=n)
                else:
                    current['line'] = n
            elif current and line.startswith('- 定义：'):
                current['def'] = line[5:].strip()
            elif current and line.startswith('- 依赖：'):
                current['deps'] = re.findall(r'D-\d{3,}', line)
            elif current and line.startswith('- 原文：'):
                current['quote'] = line[5:].strip()
            elif current and line.startswith('- 出处：'):
                src = re.sub(r'\s*<!--\s*p\.(\d+)\s*-->', r'，第 \1 页', line[5:].strip())
                current['src'] = (current['src'] + '\n' + src).strip()
            elif current and line.startswith('  - '):
                current['points'].append(line[4:].strip())
        for cid, c in list(entries.items()):
            if not c['status']:
                self.issue(path, c['line'], f'{cid} 缺状态或日期写错了，先跳过了')
                del entries[cid]
        for c in entries.values():
            c['missing'] = [d for d in c['deps'] if entries.get(d, {}).get('status') != 'mastered']
            for dep in c['missing']:
                if dep not in entries:
                    self.issue(path, c['line'], f"{c['id']} 的依赖 {dep} 不在清单里")
        return entries

    def star(self, topic, cid, on):
        entries = self.concepts(topic)
        check(cid in entries, '这条概念已经不在清单里了，请刷新', 'stale')
        if entries[cid]['star'] == on:
            return
        path = topic + '/concepts.md'
        lines = self.read(path).splitlines(True)
        nl = '\r\n' if lines and lines[0].endswith('\r\n') else '\n'
        bom = lines[0].startswith('\ufeff')
        lines[0] = lines[0].lstrip('\ufeff')
        idx = next((i for i, line in enumerate(lines) if line.strip() == '## 重点对照'), None)
        if idx is None:
            idx = next((i for i, line in enumerate(lines) if line.strip() == '## 条目'), 0)
            lines[idx:idx] = [x + nl for x in ['## 重点对照', '', '| 概念 | 为什么是重点 |', '|---|---|', '']]
        end = next((i for i in range(idx + 1, len(lines)) if lines[i].startswith('## ')), len(lines))
        if on:
            at = max((i for i in range(idx, end) if lines[i].startswith('|')), default=idx)
            lines.insert(at + 1, f'| {cid} | 网页上标的 |{nl}')
        else:
            lines[idx:end] = [s for s in lines[idx:end] if not (STAR.match(s) and STAR.match(s)[1] == cid)]
        self.write(path, '\ufeff' * bom + ''.join(lines))

    def change_status(self, topic, cid, value):
        path = topic + '/concepts.md'
        lines = self.read(path).splitlines(True)
        c = self.concepts(topic).get(cid)
        check(c, f'{path} 里找不到 {cid}，请补回条目再试', 'file')
        i = c['row'] - 1
        lines[i] = re.sub(r'[^\r\n]+', '- 状态：' + value, lines[i], count=1)
        self.write(path, ''.join(lines))

    def gaps(self, topic, action=None, gid=None, desc=None, cid=None, source='手动', file=None):
        path = topic + '/gaps.md'
        raw = self.read(path, None)
        if raw is None:
            raw = (f'# {topic} 漏洞清单\n\n- 维护：arc-concept-quiz、arc-socratic-drill 自动追加，arc-gaps 手动增改删\n'
                   '- 条目：一条一行，按记录先后追加\n\n## 条目\n\n')
        lines, result, seen = raw.splitlines(True), [], set()
        links = self.local('links')
        def line_key(line):
            key = digest(topic + '\n' + line.rstrip())[:8]
            while key in seen:
                key = digest(key)[:8]
            seen.add(key)
            return key
        start = next((i + 1 for i, s in enumerate(lines) if s.strip() == '## 条目'), None)
        if start is None:
            check(not action, f'{path} 第 1 行往后找不到「## 条目」，请补上再写', 'file')
            self.issue(path, 1, '缺「## 条目」，这份清单先跳过了')
            return []
        end = next((i for i in range(start, len(lines)) if lines[i].startswith('## ')), len(lines))
        for i in range(start, end):
            line = lines[i].rstrip()
            if not line:
                continue
            m = GAP.match(line)
            if not m or not valid_date(m[3]):
                self.issue(path, i + 1, '请按「- 描述 [编号] @ 日期 · 来源」写，这一行先跳过了')
                continue
            key = line_key(line)
            result.append(dict(id=links.get(key, key), desc=m[1], cid=m[2], date=m[3], row=i, file=m[5], **{'from': m[4]}))
        if not action:
            return result
        if action != 'delete':
            check(text(desc), '请写一句话说明错在哪')
            desc = one_line(desc)
        if action == 'add':
            nl = '\r\n' if '\r\n' in raw else '\n'
            suffix = f' · {file}' if file else ''
            tag = f' [{cid}]' if cid else ''
            prefix = '' if lines[end - 1].endswith('\n') else nl
            lines.insert(end, f'{prefix}- {desc}{tag} @ {today()} · {source}{suffix}{nl}')
            # 改写后又填了原来的描述，也不能接手旧漏洞的练习题。
            key = line_key(lines[end].lstrip('\r\n'))
            if key in links or key in links.values():
                links[key] = digest(key + str(time.time_ns()))[:8]
                self.save('links', links)
        else:
            gap = next((g for g in result if g['id'] == gid), None)
            check(gap, '这条漏洞已经不在了，请刷新', 'stale')
            i = gap['row']
            if action == 'edit':
                lines[i] = '- ' + desc + lines[i][2 + len(gap['desc']):]
                gap['desc'] = desc
            else:
                lines[i] = ''
                result.remove(gap)
            # 重复描述也能单独改。重算行对应关系，登记表里的旧编号不动。
            for key in seen:
                links.setdefault(key, key)
            seen.clear()
            for g in result:
                links[line_key(lines[g['row']])] = g['id']
            self.save('links', links)
        self.write(path, ''.join(lines))

    def enqueue(self, job_type, topic, **fields):
        jid = self.new_id('j')
        job = dict(data=dict(id=jid, topic=topic, type=job_type, **fields), st='new', since=now(), created=now())
        self.jobs[jid] = job
        self.save('jobs/' + jid, job)
        return job

    def job(self, jid, *kinds):
        j = self.jobs.get(jid)
        check(j and j['st'] in ('new', 'taken'), '这个任务已交完或已取消，请用 status 查看', 'stale')
        check(not kinds or j['data']['type'] in kinds, '这个任务用错了命令，请核对任务类型')
        return j

    def progress(self, job, done=False):
        job['since'] = now()
        if done:
            job['st'] = 'done'
        self.save('jobs/' + job['data']['id'], job)

    def fail(self, jid, msg):
        j = self.job(jid)
        j['error'] = msg
        self.progress(j, True)
        if j['data']['type'] == 'make_quiz':
            q = self.sessions[j['sid']]
            q.update(st='done', cancelled=True)
            self.record(q, quiz_md(q))

    def take(self, wait=False, first=False, owner=None, wid=None):
        if owner is None:
            owner = self.local('owner')
        ready = [j for j in self.jobs.values() if j['st'] == 'new' or (j['st'] == 'taken' and (first or not wait))]
        if wait:
            # 只有新提交需要等学生停笔，重发未交完的任务不用再等。
            if ready and all(j['st'] == 'new' for j in ready):
                last = max([datetime.fromisoformat(j['since']).timestamp() for j in ready] +
                           [self.local('submission').get('time', 0)])
                if time.time() - last < 1:
                    ready = []
            self.save('waiter', dict(beat=time.time()) if ready else dict(pid=os.getpid(), wid=wid, gen=owner.get('generation', 0), beat=time.time()))
            if not ready:
                return None
        jobs = []
        for j in reversed(ready):
            j['st'] = 'taken'
            data = j['data']
            if owner:
                j.update(gen=owner.get('generation', 0), by=owner.get('client'), claim=secrets.token_hex(8))
                data = dict(data, claim=j['claim'])
            self.progress(j)
            if data['type'] == 'make_problems':
                files = self.problem_files(data)
                if files:
                    data = dict(data, done=len(files), done_files=sorted(files))
            jobs.append(data)
        return {'jobs': jobs}

    def link(self):
        mode = self.client_info()['mode']
        pending = sum(1 for j in self.jobs.values() if j['st'] == 'new')
        cutoff = time.time() - 600
        taken = [j for j in self.jobs.values() if j['st'] == 'taken']
        active = [j for j in taken if datetime.fromisoformat(j['since']).timestamp() >= cutoff]
        n, since = 0, None
        if active:
            st, since = 'busy', max(j['since'] for j in active)
            n = sum(len(j['data'].get('items', [])) + j['data'].get('n', 0) - j.get('count', 0)
                    + sum(len(c['types']) for c in j['data'].get('concepts', [])) for j in active)
        elif mode == 'manual':
            st = 'manual'
            since = min((j['created'] for j in self.jobs.values() if j['st'] == 'new'), default=None)
        else:
            beat = self.local('waiter').get('beat')
            if beat is None:
                st = 'wait'
            else:
                # 交完任务到重新等待之间没有心跳，刚有进展也算在线。
                last = max((j['since'] for j in self.jobs.values() if j['st'] != 'new'), default=None)
                beat = max(beat, datetime.fromisoformat(last).timestamp() if last else 0)
                st = 'on' if time.time() - beat <= 15 else 'off'
        return dict(st=st, n=n, since=since, mode=mode, pending=pending, stale=len(taken) - len(active))

    def latest_quiz(self, topic):
        return next((s for k, s in self.sessions.items() if k.startswith('q') and s['topic'] == topic), None)

    def quiz_start(self, topic, size, focus=None):
        old = self.latest_quiz(topic)
        check(not old or old['st'] == 'done', '上一组还没做完，请先回到问答页', 'busy')
        cs = self.concepts(topic)
        check(not focus or focus in cs, '清单里找不到点名的概念，请刷新后再选', 'stale')
        def priority(c):
            if c['id'] == focus:
                return 0, ''
            if c['date'] and c['date'] < today():
                return 1, c['date']
            if c['status'] == 'misconceived':
                return 2, ''
            return (3 if not c['missing'] else 4, '') if c['status'] == 'untested' else (5, '')
        chosen = sorted((c for c in cs.values() if priority(c)[0] < 5), key=priority)[:size]
        check(chosen, '今天没有可出的概念，可以在概念页点名', 'nothing')
        q = self.start(topic, 'q', '概念问答')
        q.update(st='making', size=size, concepts=[], order=[], drafts={})
        missed = {g['cid']: g['desc'] for g in self.gaps(topic)}
        for c in chosen:
            cid, star = c['id'], c['star']
            mode = {'untested': '新题', 'misconceived': '重测'}.get(c['status'], '复验')
            types = ['essay' if star else 'fill'] if mode == '复验' else ['choice', 'fill'] + ['essay'] * star
            prev = next((p for k, s in self.sessions.items() if k.startswith('q') and s['topic'] == topic
                         for p in s['concepts'] if p['id'] == cid and p['items']), None)
            carry = bool(prev and not prev['result'] and prev['old'] == c['raw'])
            if carry and (prev.get('partial') or any(i['answer'] is not None for i in prev['items'])):
                types = [i['type'] for i in prev['items'] if i['st'] == 'dropped'] or types
            else:
                carry = False
            meta = dict(cid=cid, mode=mode, types=types, missed=missed.get(cid), **pick(c, 'name def points quote src'))
            q['concepts'].append(dict(id=cid, star=star, mode=mode, old=c['raw'], meta=meta, items=[], fixes=[],
                                      taught=False, result=None, partial=carry, failed=carry and prev['failed']))
        j = self.enqueue('make_quiz', topic, concepts=[c['meta'] for c in q['concepts']])
        j['sid'] = q['id']
        self.save('jobs/' + j['data']['id'], j)
        self.record(q, quiz_md(q))

    def quiz_put(self, jid, data):
        j = self.job(jid, 'make_quiz')
        q, keys = self.sessions[j['sid']], {}
        validate_quiz(j['data']['concepts'], data.get('concepts'))
        for c, made in zip(q['concepts'], data['concepts']):
            for n, item in enumerate(made['items'], 1):
                key = f"{c['id']}.{n}"
                keys[key] = pick(item, 'right traps accept show points')
                c['items'].append(dict(key=key, st='todo', answer=None, via=None, later=False,
                                       **pick(item, 'type stem hint options')))
                q['order'].append(key)
        q.update(st='ask', since=now())
        self.save('keys/' + q['id'], keys)
        self.progress(j, True)
        self.record(q, quiz_md(q))

    def said(self, cid, data, topic=None):
        quizzes = [self.latest_quiz(t) for t in ([self.topic(topic)] if topic is not None else self.names)]
        essays = [(q, c, i, section == 'fixes') for q in quizzes if q for c in q['concepts'] if not cid or cid == c['id']
                  for section in ('fixes', 'items') for i in c[section] if i['type'] == 'essay']
        todo = [e for e in essays if e[2]['st'] == 'todo']
        check(len({e[0]['topic'] for e in todo}) <= 1, '几门课里都找到了简答题，请加 --topic 指定课题')
        if not todo and essays:
            unanswered(essays[0][2])
        if cid and any(not e[3] for e in todo):
            todo = [e for e in todo if not e[3]]
        check(len(todo) == 1, '找不到唯一一道没答的简答题，请核对概念编号')
        q, c, item, fix = todo[0]
        self.quiz_action('fix' if fix else 'answer', q['id'], item['key'], answer=data.get('text'), via='photo' if data.get('photo') else 'chat')
        return dict(cid=c['id'], key=item['key'], fix=fix)

    def quiz_action(self, action, quiz, key='', cid=None, answer=None, via='web', draft=None):
        q = self.sessions.get(quiz)
        check(q and quiz.startswith('q') and q == self.latest_quiz(q['topic']), '这一组已换了，请刷新', 'stale')
        if q['st'] == 'making' and action in ('quit', 'stop'):
            j = next(j for j in self.jobs.values() if j.get('sid') == quiz)
            self.progress(j, True)
            q.update(st='done', cancelled=True)
            self.record(q, quiz_md(q))
            return q['topic']
        check(q['st'] != 'making', '还在出题，请等题目出来再交', 'busy')
        check(q['st'] != 'done' or action in ('answer', 'fix', 'draft'), '这组已经做完了，请刷新', 'stale')
        keys = self.local('keys/' + quiz)
        order = q['order']
        if action in ('answer', 'fix', 'skip', 'drop', 'draft'):
            fix = action == 'fix' or (action == 'draft' and key.endswith('.fix'))
            base = key.removesuffix('.fix') if action == 'draft' else key
            c, item = locate(q, base, fix)
            unanswered(item)
            if action == 'draft':
                q['drafts'][key] = draft
                self.save('sessions/' + quiz, q)
                return q['topic']
            if not fix:
                order.remove(key)
            if action == 'skip':
                item['later'] = True
                order.append(key)
            elif action == 'drop':
                item['st'] = 'dropped'
            else:
                slot = key + ('.fix' if fix else '')
                info = keys[slot]
                if item['type'] == 'choice':
                    check(type(answer) is int and 0 <= answer < len(item['options']), '请从这道题的选项里选一个')
                    st = 'ok' if answer == info['right'] else 'bad'
                else:
                    check(text(answer), '请先写下你的回答')
                    hit = item['type'] == 'fill' and normalize(answer) in map(normalize, info['accept'])
                    st = 'ok' if hit else 'wait'
                item.update(st=st, answer=answer, via=via)
                if via == 'web':
                    q['drafts'].pop(slot, None)
                self.save('submission', {'time': time.time()})
        elif action in ('teach', 'nofix'):
            c = next((c for c in q['concepts'] if c['id'] == cid), None)
            check(c and not c['result'], '这个概念已经结算或不在本组，请刷新', 'stale')
            if action == 'teach':
                check(any(i['st'] == 'todo' for i in c['items']), '这个概念已经答完了', 'already')
                c['taught'] = True
                for i in c['items']:
                    if i['st'] == 'todo':
                        order.remove(i['key'])
                        i['st'] = 'dropped'
            for f in c['fixes']:
                if f['st'] == 'todo':
                    f['st'] = 'given'
            c['nofix'] = True
        elif action in ('stop', 'quit'):
            for key in order:
                locate(q, key)[1]['st'] = 'dropped'
            order.clear()
        self.settle(q, keys, send=not order or action == 'grade')
        return q['topic']

    def grading(self, q):
        return [j for j in self.jobs.values() if j['data'].get('quiz') == q['id'] and j['st'] != 'done']

    def settle(self, q, keys, send=False):
        jobs = self.grading(q)
        pending = {(j['data']['type'], i['key']) for j in jobs for i in j['data']['items']}
        work = {'grade': [], 'grade_fix': []}
        unfinished = False
        for c in q['concepts']:
            if c['result'] and not c['taught']:
                continue
            for item in c['items'] + c['fixes']:
                fix = item in c['fixes']
                if needs_grade(item, fix):
                    kind = 'grade_fix' if fix else 'grade'
                    unfinished = True
                    if (send or fix) and (kind, item['key']) not in pending:
                        work[kind].append(grade_item(c, item, keys, fix))
                if item['st'] == 'todo':
                    unfinished = True
            miss = next((i['miss'] for i in c['items'] if i.get('miss')), None)
            if (miss or c['taught']) and visible(q, c) and not c.get('logged'):
                desc = '说不清：' + c['meta']['name'] if c['taught'] else miss
                self.gaps(q['topic'], 'add', desc=desc, cid=c['id'], source='问答', file=q['file'].split('/', 1)[1])
                c['logged'] = True
            if c['result']:
                continue
            if not c['taught'] and any(i['st'] == 'todo' or needs_grade(i, i in c['fixes']) for i in c['items'] + c['fixes']):
                continue
            review = c['mode'] == '复验'
            c['failed'] |= (c['taught'] or any(i['st'] in ('bad', 'given') for i in (c['items'] if review else c['fixes'])))
            if not c['taught'] and any(i['st'] == 'dropped' for i in c['items']):
                continue
            if c['failed']:
                raw, label = '⚠', '有误解，下次重测'
            elif review:
                raw = c['old'] if c['old'].endswith(q['date']) else '☑'
                label = '复验通过' if raw == '☑' else '过了，明天复验'
            else:
                raw, label = '待复验 @ ' + today(), '过了，明天复验'
            if raw != c['old']:
                self.change_status(q['topic'], c['id'], raw)
            c.update(new=raw, result=dict(status=STATUS[raw.split()[0]], text=label))
        for kind, items in work.items():
            if not items:
                continue
            j = next((j for j in jobs if j['st'] == 'new' and j['data']['type'] == kind), None)
            if j:
                j['data']['items'].extend(items)
                self.progress(j)
            else:
                self.enqueue(kind, q['topic'], quiz=q['id'], items=items)
        st = 'ask' if q['order'] else 'settle' if unfinished else 'done'
        if q['st'] != st:
            q.update(st=st, since=now())
        self.record(q, quiz_md(q))

    def grade(self, jid, data):
        j = self.job(jid, 'grade', 'grade_fix')
        task = j['data']
        fix = task['type'] == 'grade_fix'
        q = self.sessions[task['quiz']]
        keys = self.local('keys/' + q['id'])
        check(isinstance(data.get('items'), list) and data['items'], '请给出要批的题和结果')
        for row in data['items']:
            check(isinstance(row, dict), '请逐题写明题号和批改结果')
            key = row.get('key')
            req = next((i for i in task['items'] if i['key'] == key), None)
            check(req, f'{key} 不在待批题里，请核对任务编号')
            c, i = locate(q, key, fix)
            ok = row.get('ok')
            check(type(ok) is bool and not (req['need'] == 'fix' and ok), f'{key} 请写明对错，已判错的题不能改成对')
            if not ok:
                check(text(row.get('lead')) and text(row.get('why')), f'{key} 请写一句结论和讲解')
            if not ok and not fix:
                check(text(row.get('miss')), f'{key} 请写明错在哪')
                i['miss'] = row['miss']
                if c['mode'] != '复验' and not c['taught']:
                    f = row.get('fix') or {}
                    check(isinstance(f, dict) and f.get('type') in ('fill', 'essay') and text(f.get('stem')),
                          f'{key} 请出一道填空或简答订正题')
                    validate_short(key, f)
                    keys[key + '.fix'] = pick(f, 'accept show points')
                    c['fixes'].append(dict(key=key, st='given' if c.get('nofix') else 'todo', answer=None,
                                           **pick(f, 'type stem hint')))
            i.update(st='ok' if ok else 'bad', graded=True, **pick(row, 'lead why'))
            task['items'].remove(req)
        self.progress(j, not task['items'])
        self.save('keys/' + q['id'], keys)
        self.settle(q, keys)

    def quiz_view(self, q):
        if not q or q.get('cancelled') or (q['st'] == 'done' and not (self.root / q['file']).is_file()):
            return None
        keys, jobs = self.local('keys/' + q['id']), self.grading(q)
        view = dict(**pick(q, 'id st since size order drafts'), waiting=0, grading=None, concepts=[])
        view['queued'] = q['st'] == 'making' and any(
            j.get('sid') == q['id'] and j['data']['type'] == 'make_quiz' and j['st'] == 'new' for j in self.jobs.values())
        if jobs:
            view['grading'] = dict(n=sum(len(j['data']['items']) for j in jobs), since=max(j['since'] for j in jobs),
                                   queued=all(j['st'] == 'new' for j in jobs))
        for c in q['concepts']:
            row = dict(**pick(c, 'id star mode taught result'), name=None, sum=None, items=[], fixes=[])
            reveal = visible(q, c)
            if reveal:
                row['name'] = c['meta']['name']
                info = next((i for i in c['items'] if i.get('miss') or i.get('lead')), {})
                trap = next((trap_for(i, keys) for i in c['items'] if i['type'] == 'choice' and i['st'] == 'bad'), None)
                row['sum'] = dict(lead=info.get('lead') or trap, why=info.get('why'), **pick(c['meta'], 'def points src'))
            for section in ('items', 'fixes'):
                fix = section == 'fixes'
                for i in c[section]:
                    view['waiting'] += int(needs_grade(i, fix))
                    if fix and not reveal:
                        continue
                    item = pick(i, 'key type stem hint st answer')
                    secret = keys[i['key'] + ('.fix' if fix else '')]
                    judged = i['st'] in ('ok', 'bad')
                    if judged:
                        item['show'] = secret['show']
                    if not fix:
                        item.update(pick(i, 'options later via'))
                        if judged:
                            item['right'] = secret['right']
                    row[section].append(item)
            view['concepts'].append(row)
        if q['st'] == 'done':
            raw = self.read(q['file'])
            if digest(raw) != q['hash']:
                read_finished(view, raw.replace('\r\n', '\n'))
        return view

    def drill_start(self, data):
        topic = self.topic(data.get('topic'))
        check(all(text(data.get(k)) for k in ('title', 'source', 'problem', 'ask')), '开局请给出题名、来源、题目和摸底问题')
        title = one_line(data['title'])
        s = self.start(topic, 'd', re.sub(r'[/\\:]', '／', title))
        s.update(title=title, source=one_line(data['source']), problem=data['problem'], steps=0, rounds=[], end=None)
        self.drill_add(s['id'], {'ask': data['ask']}, s)
        return pick(s, 'id file')

    def drill_add(self, sid, data, s=None):
        s = s or self.sessions.get(sid)
        check(s and sid.startswith('d') and not s['end'], '找不到还没结束的这场对局，请核对编号', 'stale')
        verdict, end = data.get('verdict'), data.get('end')
        if verdict is not None:
            check(isinstance(verdict, dict) and type(verdict.get('ok')) is bool
                  and verdict.get('kind', 'verdict') in ('verdict', 'teach'), '请写明这次回答的对错和讲解')
            lead_only = verdict['ok'] and verdict.get('kind') != 'teach' and text(verdict.get('lead'))
            check(text(verdict.get('text')) or lead_only, '判错或直接讲解请写明原因，判对请写一句结论或讲解')
            if verdict['ok']:
                check(text(data.get('fold')) and (data.get('ask') or end), '这一步走通了，请给出小结和下一问，或写明怎么收尾')
        r = s['rounds'][-1] if s['rounds'] else None
        if 'answer' in data:
            a = data['answer']
            check(text(a.get('text')), '回答是空的，请写下学生的原话')
            check(not any(t['kind'] == 'answer' for t in r['turns']), '这一轮已经记过回答了', 'already')
            r['turns'].append(turn('answer', a['text'], photo=a.get('photo', False)))
            s['st'] = 'wait'
        for kind in ('question', 'reply'):
            if kind in data:
                r['turns'].append(turn(kind, data[kind]))
        if verdict:
            r['turns'].append(turn(verdict.get('kind', 'verdict'), verdict.get('text') or '', verdict.get('lead')))
            s['st'] = 'turn'
        if data.get('hint'):
            r['hints'].append(data['hint'])
        if 'steps' in data:
            check(type(data['steps']) is int and data['steps'] > 0, '请用正整数写明一共有几步')
            # 摸底后可能直接写过骨架，补报总步数时不能把那一轮改成第 1 步。
            for prev in s['rounds']:
                if prev['step'] > s['steps']:
                    prev['step'] = data['steps'] + 1
            s['steps'] = data['steps']
        if data.get('fold'):
            r['sum'] = data['fold']
        if data.get('ask') or 'goto' in data:
            bones = s['steps'] + 1
            step = r['step'] if r else 0
            if 'goto' in data:
                target = data['goto']
                check(text(data.get('ask')) and (target == '骨架' or type(target) is int and 1 <= target <= s['steps']),
                      '跳步请给出下一问，goto 写计划内的步数或「骨架」')
                step = bones if target == '骨架' else target
            elif r and r.get('sum'):
                step = bones if any(prev['step'] == bones for prev in s['rounds']) else step + 1
            s['rounds'].append(dict(step=step, turns=[turn('ask', data['ask'])], hints=[]))
            s['st'] = 'turn'
        if end:
            check(end.get('state') in ('passed', 'surrendered'), '收尾请写 passed 或 surrendered')
            check(isinstance(end.get('bones'), list) and text(end.get('text')) and isinstance(end.get('gaps'), list),
                  '收尾请给出解题骨架、收尾结论和漏洞清单')
            s.update(st=end['state'], end=pick(end, 'bones text gaps'))
            source = '对局' if s['st'] == 'passed' else '对局（认输）'
            for g in end['gaps']:
                self.gaps(s['topic'], 'add', cid=g.get('cid'), desc=g['desc'], source=source, file=s['file'].split('/', 1)[1])
        s['since'] = now()
        self.record(s, drill_md(s))

    def drill_show(self, sid=None):
        s = self.sessions.get(sid) if sid else next((s for k, s in self.sessions.items() if k.startswith('d') and not s['end']), None)
        if not s:
            old = [(stamp, f'{topic}/drills/{key}.md', d) for topic in self.names
                   for key, (d, _, _, _, stamp) in self.drills(topic).items()
                   if (key == sid if sid else not d['end'])]
            if old:
                _, path, d = max(old)
                return dict(file=path, drill=d)
        check(s and s['id'].startswith('d'), '找不到这场对局，请核对编号')
        entry = self.drills(s['topic']).get(Path(s['file']).stem)
        check(entry, f"{s['file']} 第 1 行读不出对局，请检查文件和开头的标记", 'file')
        return dict(file=s['file'], drill=entry[0])

    def seen(self, topic, sid):
        s = self.sessions.get(sid)
        check(s and s['topic'] == topic and s.get('end'), '这场对局还没结束或已不在了', 'stale')
        s['seen'] = True
        self.save('sessions/' + sid, s)

    def drills(self, topic):
        result, old_gaps = {}, None
        known = {s['file']: s for k, s in self.sessions.items() if k.startswith('d') and s['topic'] == topic}
        files = set((self.root / topic / 'drills').glob('*.md'))
        files.update(self.root / path for path, s in known.items() if not s['end'])
        for f in sorted(files):
            path = f.relative_to(self.root).as_posix()
            raw = self.read(path)
            s = known.get(path)
            if not s or (s['end'] and s['hash'] != digest(raw)):
                old = parse_drill(f.stem, raw.lstrip('\ufeff').replace('\r\n', '\n'))
                if not old:
                    self.issue(path, 1, '读不出对局标记或日期，这一场先跳过了')
                    continue
                if s:
                    old.update(id=s['id'], seen=s.get('seen'))
                elif old['end']:
                    old['seen'] = True
                s = old
                if s['end']:
                    if old_gaps is None:
                        old_gaps = self.gaps(topic)
                    s['end']['gaps'] = [pick(g, 'cid desc') for g in old_gaps if g['file'] == 'drills/' + f.name]
            answered = any(t['kind'] == 'answer' for r in s['rounds'] for t in r['turns'])
            stamp = f.stat().st_mtime_ns if f.exists() else int(datetime.fromisoformat(s['since']).timestamp() * 1e9)
            result[f.stem] = (drill_view(s), s['source'], answered, s.get('seen'), stamp)
        return dict(sorted(result.items(), key=lambda p: (p[1][0]['date'], p[1][-1]), reverse=True))

    def problems(self, topic):
        required = ('topic', 'problem_file', 'answer_file', 'question_type', 'difficulty')
        for n, r in self.jsonl(INDEX):
            if (not valid_date(r.get('date')) or not isinstance(r.get('topics'), list) or
                    ('batch' in r and not text(r['batch'])) or not all(text(r.get(k)) for k in required)):
                self.issue(INDEX, n, '请检查登记日期、课题、考点、题型、难度和文件路径，这道题先跳过了')
                continue
            if r['topic'] != topic:
                continue
            for k in ('problem_file', 'answer_file'):
                f = (self.root / r[k]).resolve()
                if (not f.is_relative_to(self.root) or not f.is_file() or
                        (k == 'problem_file' and (f.is_relative_to(self.root / '.local') or r[k] == r['answer_file']))):
                    self.issue(INDEX, n, f"找不到 {r[k]}，这道题先跳过了")
                    break
            else:
                yield r

    def make_problems(self, topic, args):
        check(not any(j['st'] != 'done' and j['data']['type'] == 'make_problems' and j['data']['topic'] == topic
                      for j in self.jobs.values()), '这门课还有一批题没出完，请等这批出好', 'busy')
        gap = args.get('gap')
        desc = None
        if gap:
            g = next((g for g in self.gaps(topic) if g['id'] == gap), None)
            check(g, '这条漏洞已经不在了，请刷新', 'stale')
            cids, desc = ([g['cid']] if g['cid'] else []), g['desc']
            reason = ('针对漏洞 ' + (g['cid'] or '')).strip()
            args = dict(n=3, range='都行', level='中', kind='都行')
        else:
            scope = args['range']
            cids = [c['id'] for c in self.concepts(topic).values() if scope == '都行' or (scope == '重点' and c['star'])
                    or c['status'] == {'有误解的': 'misconceived', '没测过的': 'untested'}.get(scope)]
            reason = '随便出' if (scope, args['level'], args['kind']) == ('都行', '中', '都行') else '、'.join([scope, args['level'], args['kind']])
        self.enqueue('make_problems', topic, **pick(args, 'n range level kind'), reason=reason, gap=gap, gapDesc=desc, cids=cids)

    def problem_files(self, data):
        return {r['problem_file'] for r in self.problems(data['topic']) if r.get('batch') == data['id']}

    def problem_put(self, jid, data):
        j = self.job(jid, 'make_problems')
        task = j['data']
        topic, total = task['topic'], task['n']
        existing = self.problem_files(task)
        check(len(existing) < total, '这批题已经出齐，请运行 problems done ' + jid)
        for key, label in [('title', '题名'), ('source', '来源'), ('stem', '题干'), ('answer', '答案正文')]:
            check(text(data.get(key)), f'请填写{label}')
        title, source = one_line(data['title']), one_line(data['source'])
        check(strings(data.get('topics')), '请至少填写一个考点')
        check(data.get('difficulty') in ('易', '中', '难'), '难度请选择易、中或难')
        check(data.get('question_type') in ('计算', '选择', '判断', '证明'), '题型请选择计算、选择、判断或证明')
        check(data.get('cognitive_level') in ('记忆', '理解', '应用', '分析', '评价', '创造'),
              '认知层级请选择记忆、理解、应用、分析、评价或创造')
        entries = self.concepts(topic) if (self.root / topic / 'concepts.md').is_file() else None
        points = []
        for cid in data['topics']:
            if entries is not None and re.fullmatch(r'D-\d{3,}', cid):
                check(cid in entries, f'{topic}/concepts.md 里找不到 {cid}，请核对考点编号')
                points.append(cid + ' ' + entries[cid]['name'])
            else:
                points.append(cid)

        day = today()
        base = day + '-' + re.sub(r'[/\\:]', '／', title)
        seq = 1
        while True:
            name = base + (f'-{seq}' if seq > 1 else '') + '.md'
            pfile, afile = f'{topic}/problems/{name}', f'.local/answers/{name}'
            if not (self.root / pfile).exists() and not (self.root / afile).exists():
                break
            seq += 1
        header = (f"# {title}\n\n- 日期：{day}\n- 考点：{'、'.join(points)}\n- 难度：{data['difficulty']}\n"
                  f"- 题型：{data['question_type']}\n- 认知层级：{data['cognitive_level']}\n"
                  f"- 来源：{'自编' if source == 'self' else source}\n\n")
        self.write(pfile, header + '## 题目\n\n' + data['stem'] + '\n')
        self.write(afile, header + data['answer'] + '\n')
        row = dict(date=day, topic=topic, **pick(data, 'topics difficulty question_type cognitive_level'),
                   source=source, problem_file=pfile, answer_file=afile, batch=jid, reason=task.get('reason'))
        if task.get('gap'):
            row['gap'] = task['gap']
        index = self.read(INDEX)
        if index and not index.endswith('\n'):
            index += '\n'
        self.write(INDEX, index + dumps(row) + '\n')
        j['count'] = len(existing) + 1
        self.progress(j)
        return dict(problem_file=pfile, answer_file=afile, count=j['count'], total=total)

    def problem_progress(self, jid, count=None):
        j = self.job(jid, 'make_problems')
        total = j['data']['n']
        if count is None:
            files = self.problem_files(j['data'])
            check(len(files) == total, f'这批要出 {total} 道，只找到 {len(files)} 道，请补齐登记行和题目、答案文件')
        else:
            check(j.get('count', 0) <= count <= total, f'已完成的题数不能倒退，也不能超过 {total}')
            j['count'] = count
        self.progress(j, count is None)

    def batches(self, topic, drills, gaps, answer=None):
        batches = {}
        prefix = self.client_info()['prefix']
        for r in self.problems(topic):
            path, day = r['problem_file'], r['date']
            pid = Path(path).stem
            raw = self.read(path).lstrip('\ufeff')
            title = field(r'^# (.+)', raw) or re.sub(r'^\d{4}-\d\d-\d\d-', '', pid)
            matched = [(d, done) for d, src, done, _, _ in drills.values()
                       if src.strip(' `') in (path, 'arc-examiner：' + title)]
            key = any(d['st'] in ('passed', 'surrendered') for d, _ in matched)
            if answer is not None:
                if pid == answer:
                    check(key, '请先在对话里通关或认输，再看参考答案', 'locked')
                    return self.read(r['answer_file'])
                continue
            done = any(a for _, a in matched)
            bid = r.get('batch') or day
            batch = batches.setdefault(bid, dict(id=bid, date=day, reason=r.get('reason'), gap=r.get('gap'), items=[]))
            for g in gaps:
                hit = g['id'] == r['gap'] if 'gap' in r else g['cid'] and g['cid'] in r['topics'] and day >= g['date']
                if hit:
                    g['total'] += 1
                    g['left'] += int(not done)
                    g.update(st='made' if g['left'] else 'done', batch=bid if not done or not g['batch'] else g['batch'])
            batch['items'].append(dict(id=pid, name=title, level=r['difficulty'], kind=r['question_type'],
                                       cids=r['topics'], done=done, key=key, stem=raw.partition('## 题目')[2].strip() or raw,
                                       cmd=prefix + 'arc-socratic-drill ' + path))
        check(answer is None, '找不到这道练习题，请刷新', 'stale')
        return sorted(reversed(list(batches.values())), key=lambda b: b['date'], reverse=True)

    def state(self, topic=None):
        if topic is None and self.names:
            def modified(t):
                f = self.root / t / 'concepts.md'
                return f.stat().st_mtime_ns if f.is_file() else 0
            topic = max(self.names, key=modified)
        if topic is not None:
            self.topic(topic)
        courses, menu, entries, counts = [], [], {}, dict.fromkeys(STATUS.values(), 0)
        for t in self.names:
            cs = self.concepts(t)
            stats = dict.fromkeys(STATUS.values(), 0)
            for c in cs.values():
                stats[c['status']] += 1
            courses.append(dict(name=t, **stats))
            opened = any(s['st'] not in ('passed', 'surrendered', 'done') for s in self.sessions.values() if s['topic'] == t)
            menu.append(dict(name=t, concepts=len(cs), open=opened))
            if t == topic:
                entries, counts = cs, stats
        q = self.quiz_view(self.latest_quiz(topic))
        hidden = {c['id'] for c in q['concepts'] if not c['sum']} if q else set()
        concepts, blocked = [], []
        for cid, c in entries.items():
            row = dict(**pick(c, 'id name type status date star why src def points'), locked=cid in hidden)
            if row['locked']:
                row.update(name='', points=[], **{'def': ''})
            row['missing'] = [entries[d]['name'] if d in entries and d not in hidden else d for d in c['missing']]
            concepts.append(row)
            if row['missing'] and row['status'] in ('pending', 'misconceived'):
                blocked.append(pick(row, 'id name missing'))
        drill, drills, activity, gaps, batches, notes = None, [], [], [], [], []
        making, failed = None, {}
        if topic:
            for s in self.sessions.values():
                if s['topic'] == topic and s.get('backup'):
                    self.issue(s['file'], 1, '手改的原文件已备份到 ' + s['backup'])
            history = self.drills(topic)
            for did, (d, _, _, seen, stamp) in history.items():
                if not seen and not drill:
                    drill = d
                tail = {'passed': '通关', 'surrendered': '认输'}.get(d['st']) or next(
                    (step['name'] for step in d['steps'] if step['st'] == 'now'), '进行中')
                drills.append(dict(id=did, tail=tail, **pick(d, 'date title')))
                activity.append((stamp, dict(date=d['date'], kind='对局', text=d['title'], tail=tail)))
            for f in sorted((self.root / topic / 'concept-sessions').glob('*.md')):
                path = f.relative_to(self.root).as_posix()
                raw = self.read(path)
                day = field(r'^- 日期：(\S+)', raw) or f.name[:10]
                names = []
                for n, line in enumerate(raw.splitlines(), 1):
                    if line.startswith('### '):
                        m = re.match(r'^### \d+\. (D-\d{3,}) (.*)（[^（）]+）\s*$', line)
                        if m:
                            names.append(m[1] if m[1] in hidden else m[2])
                        else:
                            self.issue(path, n, '这一题的标题缺编号或名称，先跳过了')
                if not valid_date(day):
                    self.issue(path, 1, '读不出问答日期，先跳过了')
                elif names:
                    activity.append((f.stat().st_mtime_ns, dict(date=day, kind='概念问答', text='、'.join(names[:2]), tail=f'{len(names)} 个概念')))
            for j in self.jobs.values():
                data = j['data']
                if data['topic'] != topic:
                    continue
                # 任务从新到旧排，只看每类最近一个，重新做过就不再提旧的原因。
                failed.setdefault('practice' if data['type'] == 'make_problems' else 'quiz', j.get('error'))
                if data['type'] == 'make_problems' and j['st'] != 'done':
                    making = dict(n=j.get('count', 0), total=data['n'], since=j['created'], queued=j['st'] == 'new')
                    target = data['gap']
            for g in self.gaps(topic):
                since = making['since'] if making and target == g['id'] else None
                if g['cid'] in hidden and g['cid'] in entries:
                    g['desc'] = g['desc'].replace(entries[g['cid']]['name'], g['cid'])
                gaps.append(dict(**pick(g, 'id desc cid from date'), st='none', batch=None, left=0, total=0, since=since,
                                 queued=bool(since and making['queued'])))
            batches = self.batches(topic, history, gaps)
            for b in batches:
                activity.append((0, dict(date=b['date'], kind='出题', text=b['reason'] or b['items'][0]['name'], tail=f"{len(b['items'])} 道")))
            registered = {r['material'] for _, r in self.jsonl('.local/distill-index.jsonl') if text(r.get('material'))}
            notes = [re.sub(r'^\d{4}-\d\d-\d\d-', '', f.stem) for f in sorted((self.root / topic / 'notes').glob('*.md'))
                     if f.relative_to(self.root).as_posix() not in registered]
        activity.sort(key=lambda pair: (pair[1]['date'], pair[0]), reverse=True)
        plan = today_plan(q, counts, concepts)
        tabs = dict(quiz=plan['n'], drill=int(bool(drill)), gaps=sum(g['st'] != 'done' for g in gaps))
        state = dict(topic=topic, topics=menu, today=plan, tabs=tabs, status=counts, courses=courses, blocked=blocked,
                     concepts=concepts, gaps=gaps, batches=batches, making=making, failed=dict(quiz=failed.get('quiz'), practice=failed.get('practice')),
                     activity=[a for _, a in activity[:5]], undistilled=notes, quiz=q, drill=drill, drills=drills,
                     errors=list(self.errors), client=self.client_info())
        state.update(rev=digest(dumps(state)), now=now(), link=self.link())
        return state

    def html(self, payload):
        template = self.read(self.template)
        check('__ARC_DATA__' in template, f'{self.template} 第 1 行起找不到网页占位符，请先生成工作台网页', 'file')
        return template.replace('__ARC_DATA__', dumps(payload).replace('<', '\\u003c'))

    def export(self, out=None):
        states, errors = {}, []
        for name in self.names:
            self.errors.clear()
            states[name] = self.state(name)
            errors.extend(e for e in self.errors if e not in errors)
        self.errors = errors
        path = str(out or 'dashboard.html')
        self.write(path, self.html(dict(mode='export', generated=today(), states=states)))
        return {'file': path}


def today_plan(q, counts, concepts):
    dates = [c['date'] for c in concepts if c['date']]
    later = [day for day in dates if day >= today()]
    upcoming = None
    if later:
        day = min(later)
        upcoming = dict(date=(date.fromisoformat(day) + timedelta(days=1)).isoformat(), n=later.count(day))
    due, fresh, bad = sum(d < today() for d in dates), counts['untested'], counts['misconceived']
    at, n = 0, 0
    if q and q['st'] != 'done':
        n = sum(f['st'] == 'todo' for c in q['concepts'] for f in c['fixes'])
        if n:
            main = 'fix'
        elif q['order']:
            main, n = 'resume', len(q['order'])
            at = next(i for i, c in enumerate(q['concepts'], 1) if c['id'] == q['order'][0].split('.')[0])
        elif q['st'] == 'making':
            main = 'making'
        else:
            main, n = 'grading', q['waiting']
    elif not concepts:
        main = 'empty'
    elif fresh == len(concepts):
        main = 'first'
    else:
        main = 'start' if due + fresh + bad else 'rest'
    return dict(main=main, n=n, at=at, due=due, bad=bad, fresh=fresh, next=upcoming)


def strings(values):
    return isinstance(values, list) and values and all(text(v) for v in values)


def validate_short(cid, item):
    if item['type'] == 'essay':
        check(strings(item.get('points')), f'{cid} 的简答题请给出判对的要点')
    else:
        accept = item.get('accept')
        check(strings(accept) and all(normalize(a) for a in accept), f'{cid} 的填空题至少给一个可接受写法')
        check(all(len(normalize(a)) <= 40 for a in accept), f'{cid} 的填空答案规整后超过 40 个字符，请换短一点的')
        check(text(item.get('show')), f'{cid} 的填空题请给出标准写法')


# JSON 源码里的反斜杠只写一个时，\vec、\nabla 会变成控制符和换行，\hbar 会只剩 hbar。
CONTROL = re.compile(r'[\x00-\x08\x0b\x0c\x0e-\x1f]|\r(?!\n)')
LOST = re.compile(r'hbar|frac|sqrt|partial|abla|[lr]angle|infty|math(?:rm|bf|cal)|varphi|omega|alpha|theta|lambda|sigma|gamma|delta|vec(?![a-z])')


def broken_formula(s):
    if CONTROL.search(s):
        return s
    s = re.sub(r'```.*?```|`[^`\n]*`|\\\$', ' ', s, flags=re.S)
    for m in re.finditer(r'\$\$(.+?)\$\$|\$([^$]+)\$', s, re.S):
        body = re.sub(r'\\(?:text|mathrm|operatorname)\s*\{[^{}]*\}|\\[a-zA-Z]+', ' ', m[1] or m[2])
        if '\t' in body or (m[2] and '\n' in body) or LOST.search(body):
            return m[0]
    return None


def check_formulas(data):
    errors = []
    def walk(v, path):
        if isinstance(v, dict):
            for k, x in v.items():
                walk(x, f'{path}.{k}' if path else k)
        elif isinstance(v, list):
            for n, x in enumerate(v):
                walk(x, f'{path}[{n}]')
        elif isinstance(v, str):
            bad = broken_formula(v)
            if bad:
                errors.append(f'{path} 的公式丢了反斜杠：{bad[:60]!r}')
    walk(data, '')
    check(not errors, '\n'.join(errors + ['请用 json.dumps 或 JSON.stringify 生成 JSON，源码里的公式用原始字符串 r"…"、String.raw`…`，或者每个反斜杠写两个']))


def validate_quiz(plan, made):
    check(isinstance(made, list) and all(isinstance(c, dict) for c in made)
          and [c.get('cid') for c in made] == [c['cid'] for c in plan], '概念编号或顺序和任务不同，请按任务顺序出题')
    errors, prompts, answers = [], [], []
    for meta, c in zip(plan, made):
        cid, items = c['cid'], c.get('items')
        if not isinstance(items, list) or any(not isinstance(i, dict) for i in items) or [i.get('type') for i in items] != meta['types']:
            errors.append(f"{cid} 的题型或顺序不对，请按顺序出{'、'.join(TYPES[t] for t in meta['types'])}")
            continue
        for item in items:
            if not text(item.get('stem')):
                errors.append(f'{cid} 缺题面，请补上')
                continue
            opts = []
            if item['type'] == 'choice':
                opts, right, traps = item.get('options') or [], item.get('right'), item.get('traps')
                if not strings(opts) or len(opts) not in (3, 4):
                    count = len(opts) if isinstance(opts, list) else 0
                    errors.append(f'{cid} 的选择题只给了 {count} 个选项，要 3 到 4 个非空选项')
                    continue
                if len(set(map(normalize, opts))) != len(opts):
                    errors.append(f'{cid} 的选项规整后有重复，请换一个')
                if type(right) is not int or not 0 <= right < len(opts):
                    errors.append(f'{cid} 的正确序号要从 0 数到 {len(opts)-1}')
                if not isinstance(traps, list) or len(traps) != len(opts) or any(n != right and not text(t) for n, t in enumerate(traps)):
                    errors.append(f'{cid} 的每个错误选项都要写明对应的误解')
            else:
                try:
                    validate_short(cid, item)
                except Error as e:
                    errors.append(str(e))
                    continue
                if item['type'] == 'fill':
                    answers.extend((cid, item, a) for a in item['accept'] if len(normalize(a)) >= 3)
            prompts.extend((cid, item, normalize(s)) for s in [item['stem']] + opts)
            for v in item.values():
                for s in v if isinstance(v, list) else [v]:
                    if isinstance(s, str) and s.count('$') % 2:
                        errors.append(f'{cid} 的公式缺一个 $，请成对写')
    for cid, item, prompt in prompts:
        for c in plan:
            if normalize(c['name']) in prompt:
                errors.append(f"{cid} 的题面或选项写出了 {c['cid']} 的名称，请换个问法")
        for owner, origin, a in answers:
            if item is not origin and normalize(a) in prompt:
                errors.append(f'{owner} 的填空答案「{a}」出现在 {cid} 的题面或选项里，换个问法')
    check(not errors, '\n'.join(errors))


def locate(q, key, fix=False):
    for c in q['concepts']:
        for i in c['fixes' if fix else 'items']:
            if i['key'] == key:
                return c, i
    raise Error('这一题已经不在了，请刷新', 'stale')


def unanswered(i):
    check(i['st'] != 'dropped', '这道题已留到下次，请刷新', 'stale')
    place = '对话里' if i.get('via') in ('chat', 'photo') else '网页上'
    check(i['st'] == 'todo', f'这道题已经在{place}交过了', 'already')


def visible(q, c):
    return c['taught'] or (any(i['answer'] is not None for i in c['items']) and
                           (not q['order'] or all(i['st'] in ('ok', 'bad') for i in c['items'])))


def needs_grade(item, fix):
    return item['st'] == 'wait' or (not fix and item['st'] == 'bad' and not item.get('graded'))


def trap_for(i, keys):
    return keys[i['key']]['traps'][i['answer']] if i['type'] == 'choice' and i['st'] == 'bad' else None


def grade_item(c, i, keys, fix):
    key = i['key']
    orig = next(x for x in c['items'] if x['key'] == key)
    row = dict(**pick(orig, 'key type stem options answer via'), **pick(keys[key], 'right accept points'),
               need='fix' if not fix and i['st'] == 'bad' else 'judge', mode=c['mode'], trap=trap_for(orig, keys),
               concept=pick(c['meta'], 'cid name def points quote'))
    if fix:
        row['fix'] = dict(**pick(i, 'type stem hint answer'), **pick(keys[key + '.fix'], 'accept points show'))
    return row


def quiz_md(q):
    tags = {'chat': '（对话里答的）', 'photo': '（对话里答的）（手写照片转录）'}
    marker = 'done' if q['st'] == 'done' else 'open'
    parts = [f"<!-- arc-concept: {marker} -->", f"# 概念问答：{q['topic']}", f"- 日期：{q['date']}\n- 清单：{q['topic']}/concepts.md"]
    for n, c in enumerate(q['concepts'], 1):
        answered = [i for i in c['items'] if i['answer'] is not None]
        if not answered and not c['taught']:
            continue
        parts += [f"### {n}. {c['id']} {c['meta']['name']}（{c['mode']}）", f"- 状态：{c['old']} → {c.get('new', c['old'])}"]
        for i in answered:
            parts.append(f"**{TYPES[i['type']]}**：" + md(i['stem']))
            if i['options']:
                parts.append('\n'.join(f'{j}. {md(o)}' for j, o in enumerate(i['options'], 1)))
            tag = tags.get(i['via'], '')
            answer = str(i['answer'] + 1) if i['type'] == 'choice' else md(i['answer'])
            parts += [f'**我的回答**{tag}：{answer}', '**结论**：' + conclusion(i)]
            for f in c['fixes']:
                if f['key'] == i['key'] and f['st'] != 'todo':
                    tag = tags.get(f.get('via'), '')
                    parts += ['**订正题**：' + md(f['stem']), f'**订正回答**{tag}：' + md(f['answer'] or '先不订正'), '**订正结论**：' + conclusion(f)]
        if c['taught']:
            parts.append('**结论**：直接讲给我听。')
    return '\n\n'.join(parts) + '\n'


def conclusion(i):
    return {'ok': '对。', 'bad': '错。', 'wait': '等批改。', 'given': '先不订正。'}[i['st']] + md((i.get('lead') or '') + (i.get('why') or ''))


def read_finished(view, raw):
    # 结算后以手改的记录为准。题号、标准答案等未写进正文的字段仍从原题取。
    blocks = {m[1]: m for m in re.finditer(r'^### \d+\. (D-\d+) (.*)（([^（）]+)）\n([\s\S]*?)(?=^### |\Z)', raw, re.M)}
    for c in view['concepts']:
        m = blocks.get(c['id'])
        if not m or not c['sum']:
            continue
        c.update(name=m[2], mode=m[3])
        status = field(r'^- 状态：.*→\s*(\S+)', m[4])
        if c['result'] and status in STATUS and c['result']['status'] != STATUS[status]:
            c['result'] = dict(status=STATUS[status], text=status)
        for item in c['items']:
            if item['st'] == 'dropped':
                continue
            label = TYPES[item['type']]
            part = field(r'^\*\*' + label + r'\*\*：([\s\S]*?)(?=^\*\*(?:选择题|填空题|简答题)\*\*|\Z)', m[4])
            if not part:
                continue
            body = part.partition('**我的回答**')[0].strip()
            item['stem'] = body.partition('\n\n1. ')[0]
            if item['type'] == 'choice':
                item['options'] = re.findall(r'^\d+\. (.*)', body, re.M)
            fix = next((f for f in c['fixes'] if f['key'] == item['key']), None)
            for target, prefix, result in ((item, '我的回答', '结论'), (fix, '订正回答', '订正结论')):
                if not target:
                    continue
                value = field(r'^\*\*' + prefix + r'\*\*[^：\n]*：([\s\S]*?)(?=^\*\*)', part)
                if target['type'] == 'choice':
                    if value.isdecimal():
                        target['answer'] = int(value) - 1
                elif target['st'] != 'given':
                    target['answer'] = value
                verdict = field(r'^\*\*' + result + r'\*\*：([对错])', part)
                if verdict:
                    target['st'] = 'ok' if verdict == '对' else 'bad'


def turn(kind, value, lead=None, photo=False):
    return dict(by='me' if kind in ('answer', 'question') else 'claude', kind=kind, photo=photo, lead=lead, text=value)


def step_name(step, total):
    return '摸底' if step == 0 else '写骨架' if step > total else f'第 {step} 步'


def drill_view(s):
    d = dict(**pick(s, 'id title date problem st since end'), steps=[], log=[], turns=[], q=None, hints=[])
    rounds, total = s['rounds'], s['steps']
    furthest = max((r['step'] for r in rounds), default=0)
    for step in range(max(total + 2 if total else 1, furthest + 1)):
        name = step_name(step, total)
        rs = [r for r in rounds if r['step'] == step]
        turns = [t for r in rs for t in r['turns']]
        if not rs:
            note, st = ('跳过', 'skip') if 0 < step < furthest else ('', 'todo')
        elif step > total and rs[-1] is not rounds[-1] and not s['end']:
            note, st = '', 'todo'
        elif rs[-1].get('sum') or rs[-1] is not rounds[-1] or s['end']:
            note, st = f'{len(rs)} 轮', 'done'
            d['log'].append(dict(name=name, sum=rs[-1].get('sum'), turns=turns))
        else:
            note, st = '进行中', 'now'
            if not any(t['kind'] == 'answer' for t in rs[-1]['turns']):
                # 没答的这一问只放在 q 里，来回里再放一份网页会显示两遍。
                turns.remove(next(t for t in rs[-1]['turns'] if t['kind'] == 'ask'))
            d.update(turns=turns, q=next((t['text'] for t in rs[-1]['turns'] if t['kind'] == 'ask'), None),
                     hints=[h for r in rs for h in r['hints']])
        d['steps'].append(dict(name=name, note=note, st=st))
    return d


def drill_md(s):
    marker = s['st'] if s['end'] else 'open'
    parts = [f'<!-- arc-drill: {marker} -->', '# 答题：' + s['title'], f"- 日期：{s['date']}\n- 来源：{s['source']}",
             '## 题目', md(s['problem'])]
    labels = {'ask': '问题', 'answer': '你的回答', 'question': '学生提问', 'reply': '回复', 'teach': 'tutor 结论', 'verdict': 'tutor 结论'}
    for n, r in enumerate(s['rounds'], 1):
        name = step_name(r['step'], s['steps'])
        if name == '写骨架':
            name = '终局：写骨架'
        elif r['step']:
            name += f" / 共 {s['steps']} 步"
        parts.append(f'## 第 {n} 轮（{name}）')
        for kind in ('ask', 'answer', 'hint', 'qa', 'verdict'):
            if kind == 'hint':
                parts.append('**提示**：' + md('\n'.join(r['hints']) or '（本轮未触发）'))
                continue
            kinds = {'qa': ('question', 'reply'), 'verdict': ('verdict', 'teach')}.get(kind, (kind,))
            turns = [t for t in r['turns'] if t['kind'] in kinds]
            if not turns and kind != 'qa':
                parts.append(f'**{labels[kind]}**：')
            for t in turns:
                tag = '\n\n（手写照片转录）\n\n' if t['photo'] else ''
                parts.append(f"**{labels[t['kind']]}**：{tag}" + md((t['lead'] or '') + t['text']))
    if s['end']:
        parts += ['## 解题骨架', '\n'.join(f'{n}. {md(b)}' for n, b in enumerate(s['end']['bones'], 1)),
                  '## 通关总结', '- 收尾结论：' + md(s['end']['text'])]
    return '\n\n'.join(parts) + '\n'


def field(pattern, raw):
    m = re.search(pattern, raw, re.M)
    return m[1].strip() if m else ''


def parse_drill(did, raw):
    marker = re.match(r'<!-- arc-drill: (open|passed|surrendered) -->', raw)
    day = field(r'^- 日期：(\S+)', raw) or did[:10]
    if not marker or not valid_date(day):
        return None
    st = marker[1]
    s = dict(id=did, title=field(r'^# 答题：(.+)', raw) or did[11:], source=field(r'^- 来源：(.+)', raw), date=day,
             st='turn' if st == 'open' else st, problem=field(r'^## 题目\s*([\s\S]*?)(?=^## |\Z)', raw),
             rounds=[], steps=int(field(r'共\s*(\d+)\s*步', raw) or 0), end=None)
    labels = {'问题': 'ask', '你的回答': 'answer', '学生提问': 'question', '回复': 'reply', 'tutor 结论': 'verdict'}
    for m in re.finditer(r'^## 第\s*\d+\s*轮(.*)\n([\s\S]*?)(?=^## |\Z)', raw, re.M):
        step = s['steps'] + 1 if '骨架' in m[1] else int(field(r'第\s*(\d+)\s*步', m[1]) or 0)
        r = dict(step=step, hints=[], turns=[])
        for f in re.finditer(r'^\*\*([^*\n]+)\*\*[：:]?([\s\S]*?)(?=^\*\*|\Z)', m[2], re.M):
            name, value = f[1].rstrip('：'), f[2].strip()
            photo = value.startswith('（手写照片转录）')
            value = value.removeprefix('（手写照片转录）').strip()
            if name == '提示' and value and value != '（本轮未触发）':
                r['hints'].append(value)
            if name in labels and value and not value.startswith('<!--'):
                r['turns'].append(turn(labels[name], value, photo=photo))
        s['rounds'].append(r)
    if st != 'open':
        bones = field(r'^## 解题骨架\s*([\s\S]*?)(?=^## |\Z)', raw)
        s['end'] = dict(bones=re.findall(r'^\d+\. (.*)', bones, re.M), text=field(r'^- 收尾结论：(.*)', raw), gaps=[])
    return s
