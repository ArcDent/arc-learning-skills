"""只在本机收发网页请求；学习记录的读写都交给 arc_core。"""
import errno
import http.client
import json
import os
import secrets
import subprocess
import sys
import time
import webbrowser
from contextlib import closing
from http.cookies import CookieError, SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit

from arc_core import ARC, TEMPLATE, Error, alive, check, digest, dumps, locked, now

PROTO = 3
PAGES = ('today', 'quiz', 'drill', 'practice', 'gaps', 'concepts')
FIELDS = {'quiz/start': 'topic size focus?', 'quiz/answer': 'quiz key answer', 'quiz/skip': 'quiz key',
          'quiz/drop': 'quiz key', 'quiz/teach': 'quiz cid', 'quiz/grade': 'quiz', 'quiz/stop': 'quiz',
          'quiz/quit': 'quiz', 'quiz/fix': 'quiz key answer', 'quiz/nofix': 'quiz cid', 'draft': 'quiz key text',
          'star': 'topic cid on', 'gaps/add': 'topic desc cid?', 'gaps/edit': 'topic id desc', 'gaps/delete': 'topic id',
          'problems/make': 'topic range level kind n', 'drill/seen': 'topic id', 'export': ''}


def post(db, route, args):
    check(route in FIELDS and isinstance(args, dict), '找不到这个操作，请刷新页面')
    fields = 'topic gap' if route == 'problems/make' and 'gap' in args else FIELDS[route]
    required = {k for k in fields.split() if not k.endswith('?')}
    check(required <= args.keys() <= set(fields.replace('?', '').split()), '请求内容和操作不符，请刷新页面')
    for k, v in args.items():
        if k not in ('answer', 'size', 'n', 'on') and not (k in ('cid', 'focus') and k not in required and v is None):
            check(isinstance(v, str), f'{k} 请用文字填写')
    topic = db.topic(args['topic']) if 'topic' in args else None
    action = route.split('/')[-1]
    if route == 'export':
        return db.export(), None
    if route == 'quiz/start':
        check(type(args['size']) is int and args['size'] in (3, 5, 8), '一组请选 3、5 或 8 个概念')
        db.quiz_start(topic, args['size'], args.get('focus'))
    elif route == 'draft':
        db.quiz_action('draft', args['quiz'], args['key'], draft=args['text'])
        return {}, None
    elif route.startswith('quiz/'):
        topic = db.quiz_action(action, **args)
    elif route == 'star':
        check(isinstance(args['on'], bool), '请说明标上还是取消重点')
        db.star(**args)
    elif route.startswith('gaps/'):
        cid = args.get('cid')
        check(not cid or cid in db.concepts(topic), '找不到这个概念，请刷新后重新选')
        db.gaps(topic, action, args.get('id'), args.get('desc'), cid)
    elif route == 'problems/make':
        if 'gap' not in args:
            check(args['range'] in ('都行', '有误解的', '重点', '没测过的') and args['level'] in ('易', '中', '难')
                  and args['kind'] in ('都行', '计算', '选择', '判断', '证明') and type(args['n']) is int and args['n'] in (1, 3, 5),
                  '请重新选择出题范围、难度、题型和题数')
        else:
            check(args['gap'], '请选择要练的漏洞')
        db.make_problems(topic, args)
    else:
        db.seen(topic, args['id'])
    return None, topic


def get(db, route, args):
    if route == 'state':
        check(args.keys() <= {'topic', 'rev'}, '查询进度只需要课题和上次的版本号')
        state = db.state(args.get('topic'))
        if args.get('rev') == state['rev']:
            return dict(same=True, now=state['now'], link=state['link'])
        return {'state': state}
    check(route in ('drill', 'answer') and args.keys() == {'topic', 'id'} and args['id'], '请指定课题和记录编号')
    topic, key = db.topic(args['topic']), args['id']
    history = db.drills(topic)
    if route == 'answer':
        return {'text': db.batches(topic, history, [], key)}
    check(key in history, '找不到这一场对局，请刷新', 'stale')
    return {'drill': history[key][0]}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        # 入口地址里有令牌，不写到终端。
        pass

    def send(self, status, body, mime='application/json', headers=None):
        data = (dumps(body) if isinstance(body, dict) else body).encode()
        self.send_response(status)
        self.send_header('Content-Type', mime + '; charset=utf-8')
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-store')
        for k, v in (headers or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        try:
            self.request_arc()
        except Error as e:
            status = {'already': 409, 'stale': 409, 'busy': 409, 'moved': 401, 'locked': 403}.get(e.code, 400)
            self.send(status, dict(ok=False, code=e.code, msg=str(e)))
        except OSError as e:
            self.send(400, dict(ok=False, code='file', msg=f'{e.filename} 第 1 行起读写不了，请检查文件权限'))

    do_POST = do_GET

    def request_arc(self):
        s = self.server
        url = urlsplit(self.path)
        host, port = self.headers.get('Host'), s.server_port
        check(host in (f'127.0.0.1:{port}', f'localhost:{port}'), '请用工作台给出的本机地址打开')
        if url.path == '/health' and self.command == 'GET':
            return self.send(200, dict(ok=True, proto=PROTO, inst=s.inst))
        s.last = time.monotonic()
        args = dict(parse_qsl(url.query, keep_blank_values=True))
        cookie = f'arc_{port}'
        try:
            token = SimpleCookie(self.headers.get('Cookie', '')).get(cookie)
        except CookieError:
            token = None
        valid = token and token.value == s.token
        if url.path == '/' and self.command == 'GET':
            if 'k' in args and args['k'] == s.token:
                page = args.get('p', '')
                check(not page or page in PAGES, '找不到这个页面，请重新打开工作台')
                query = ''
                if 'topic' in args:
                    with locked(s.root, s.template) as db:
                        query = '?' + urlencode({'topic': db.topic(args['topic'])})
                return self.send(302, '', 'text/plain', headers={'Location': '/' + query + ('#' + page if page else ''),
                                 'Set-Cookie': f'{cookie}={s.token}; Path=/; HttpOnly; SameSite=Strict'})
            if not valid:
                try:
                    with locked(s.root, s.template) as db:
                        prefix = db.client_info()['prefix']
                except (Error, OSError):
                    prefix = '/'
                return self.send(403, '请在对话里运行 ' + prefix + 'arc-dashboard 打开', 'text/plain')
            with locked(s.root, s.template) as db:
                html = db.html({'mode': 'live'})
            return self.send(200, html, 'text/html')
        check(url.path.startswith('/api/'), '找不到这个页面，请回工作台')
        check(valid, '服务已重开，请回到对话重新打开工作台', 'moved')
        check(self.headers.get('X-Arc') == '1' and self.headers.get('Origin', 'http://' + host) == 'http://' + host,
              '请在同一个工作台页面里操作')
        route = url.path[5:]
        size = self.headers.get('Content-Length', '0')
        check(size.isdecimal() and len(size) < 10 and int(size) <= 256 * 1024, '一次最多提交 256 KB，请缩短内容')
        if self.command == 'POST':
            try:
                body = json.loads(self.rfile.read(int(size)) or b'{}')
            except ValueError as e:
                raise Error('提交的内容不是完整的 JSON，请重新提交') from e
            with locked(s.root, s.template) as db:
                result, topic = post(db, route, body)
            if result is not None:
                return self.send(200, dict(ok=True, **result))
            route, args = 'state', {'topic': topic}
        with locked(s.root, s.template) as db:
            result = get(db, route, args)
        self.send(200, dict(ok=True, **result))


def running(db):
    info = db.local('server')
    return info if alive(info.get('pid')) else None


def probe(info):
    try:
        with closing(http.client.HTTPConnection('127.0.0.1', info['port'], timeout=0.3)) as conn:
            conn.request('GET', '/health')
            response = conn.getresponse()
            if response.status != 200:
                return False
            data = json.loads(response.read())
            return (isinstance(data, dict) and data.get('proto') == PROTO
                    and bool(info.get('inst')) and data.get('inst') == info['inst'])
    except PermissionError:
        return info.get('proto') == PROTO
    except (OSError, http.client.HTTPException, ValueError):
        return False


def serve(root, err_name='server_error'):
    start = 20000 + int(digest(str(root))[:8], 16) % 40000
    error = None
    with locked(root) as db:
        if running(db):
            return
        for port in range(start, start + 20):
            try:
                server = ThreadingHTTPServer(('127.0.0.1', port), Handler)
                break
            except OSError as e:
                if isinstance(e, PermissionError) or e.errno in (errno.EACCES, errno.EPERM):
                    error = '当前环境禁止监听本机端口，请放行本次启动权限，或在终端运行启动命令后重试'
                    break
                reason = str(e)
        else:
            error = f'本机 20 个端口都没能打开，请检查端口占用。{reason}'
        if error:
            db.save(err_name, dict(msg=error))
        else:
            server.root, server.template, server.token = root, TEMPLATE, secrets.token_urlsafe()
            server.inst = secrets.token_hex(8)
            server.timeout, server.last = 1, time.monotonic()
            db.save('server', dict(port=port, token=server.token, pid=os.getpid(), started=now(), proto=PROTO, inst=server.inst))
    # 退出锁后再抛错，让启动命令能读到已经落盘的原因。
    if error:
        raise Error(error)
    with server:
        while True:
            server.handle_request()
            with locked(root) as db:
                if db.local('server').get('token') != server.token:
                    break
                if time.monotonic() - server.last >= 14400 and time.time() - db.local('waiter').get('beat', 0) >= 14400:
                    db.save('server', {})
                    break


def stop(root):
    with locked(root) as db:
        info = running(db)
        db.save('server', {})
        db.save('waiter', {})
    # 等旧进程释放端口，紧接着 open 时才能沿用原地址。
    if info and info.get('token'):
        for _ in range(30):
            if not alive(info['pid']):
                break
            time.sleep(.05)


def open_page(root, page, topic, no_browser, caller=None):
    proc, err_name = None, None
    failure = '本机服务没能启动，请检查监听权限和端口占用'
    try:
        for attempt in range(101):
            with locked(root) as db:
                if not attempt and topic:
                    db.topic(topic)
                info = running(db)
                if not info and proc and proc.poll() is not None:
                    raise Error(db.local(err_name).get('msg', failure))
            if not info:
                if not proc:
                    err_name = 'server_error-' + secrets.token_hex(8)
                    proc = subprocess.Popen([sys.executable, '-B', str(Path(__file__).resolve()), err_name], cwd=root,
                                            start_new_session=True, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                                            stderr=subprocess.DEVNULL)
                time.sleep(.05)
                continue
            started = proc is not None and info['pid'] == proc.pid
            if not started and info.get('token') and info.get('proto') != PROTO:
                stop(root)
                continue
            valid = info.get('token') and (started or probe(info))
            with locked(root) as db:
                # 探活期间可能有另一个 open 重启了服务，只处理刚才核对过的实例。
                if not valid:
                    if db.local('server').get('inst') == info.get('inst'):
                        db.save('server', {})
                    continue
                if running(db) != info:
                    continue
                owner = db.claim_owner(caller)
                w = db.local('waiter')
                waiting = bool(owner['mode'] == 'auto' and alive(w.get('pid')) and w.get('gen') == owner.get('generation')
                               and time.time() - w.get('beat', 0) <= 15)
                if w and not waiting:
                    db.save('waiter', {})
                break
        else:
            raise Error(failure)
    finally:
        if err_name:
            (root / ARC / (err_name + '.json')).unlink(missing_ok=True)
    query = dict(k=info['token'], p=page)
    if topic:
        query['topic'] = topic
    url = f"http://127.0.0.1:{info['port']}/?{urlencode(query)}"
    try:
        browser = not no_browser and bool(webbrowser.open(url))
    except (webbrowser.Error, OSError):
        browser = False
    return dict(started=started, url=url, client=owner['client'], mode=owner['mode'], browser=browser, waiting=waiting)


if __name__ == '__main__':
    serve(Path.cwd(), sys.argv[1] if len(sys.argv) > 1 else 'server_error')
