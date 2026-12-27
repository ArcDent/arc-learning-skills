import copy
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

SCRIPTS = Path(__file__).resolve().parents[1] / 'scripts'
sys.path.insert(0, str(SCRIPTS))
sys.path.insert(0, str(SCRIPTS.parents[1] / 'arc-distill'))
import arc_core as core
import audit_concepts

TOPIC = '物理'
PENDING = '待复验 @ ' + core.today()
OLD = '待复验 @ 2020-01-01'
CHOICE = dict(type='choice', stem='请选择', options=['甲', '乙', '丙'], right=1, traps=['误解甲', None, '误解丙'])
FILL = dict(type='fill', stem='求值', accept=['隐秘写法'], show='$标准答案$', hint='填一个词')
ESSAY = dict(type='essay', stem='为什么', points=['评分细则'])


def concept(n, state='☐', dep=''):
    return (f'### D-{n:03} 名称{n}（定义）\n\n- 定义：定义{n}\n- 要点：\n  - 要点{n}\n'
            f'- 原文：原文{n}\n- 出处：材料 <!-- p.3 -->\n- 依赖：{dep}\n- 状态：{state}\n')


def questions(job):
    models = {'choice': CHOICE, 'fill': FILL, 'essay': ESSAY}
    return dict(concepts=[dict(cid=c['cid'], items=[copy.deepcopy(models[t]) for t in c['types']]) for c in job['concepts']])


def wrong(key, fix=FILL):
    return dict(key=key, ok=False, lead='错了', why='应这样算', miss='漏了一项', fix=fix)


class Fixture(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.folder = self.root / TOPIC
        self.folder.mkdir()
        self.template = self.root / 'workbench.html'
        self.template.write_text('<script id="arc-data" type="application/json">__ARC_DATA__</script>')
        self.list = self.folder / 'concepts.md'
        self.list.write_text('## 条目\n' + concept(1))

    def call(self, name, *args, **kwargs):
        with core.locked(self.root, self.template) as db:
            return getattr(db, name)(*args, **kwargs)

    def state(self):
        return self.call('state', TOPIC)

    def job(self):
        return self.call('take')['jobs'][0]

    def start(self, focus=None, star=False):
        if star:
            self.call('star', TOPIC, 'D-001', True)
        self.call('quiz_start', TOPIC, 3, focus)
        j = self.job()
        self.call('quiz_put', j['id'], questions(j))
        self.qid = self.state()['quiz']['id']
        return j['concepts']

    def act(self, action, n=1, answer=None, cid='D-001'):
        self.call('quiz_action', action, self.qid, f'{cid}.{n}', cid, answer)

    def grade(self, *items):
        self.call('grade', self.job()['id'], dict(items=list(items)))

    def drill(self, source='自编'):
        return self.call('drill_start', dict(topic=TOPIC, title='题名', source=source, problem='算一算', ask='先做什么'))

    def register(self, **extra):
        row = dict(topic=TOPIC, topics=['D-001'], date=core.today(), difficulty='进阶', question_type='填空',
                   problem_file='物理/problems/题名.md', answer_file='.local/answers/题名.md', **extra)
        for key, data in [('problem_file', '# 题名\n## 题目\n求解'), ('answer_file', '私有答案')]:
            f = self.root / row[key]
            f.parent.mkdir(parents=True, exist_ok=True)
            f.write_text(data)
        (self.root / core.INDEX).write_text('坏行\n' + json.dumps(row) + '\n{}\n')
        return row


class CoreTests(Fixture):
    def test_detect_client(self):
        self.assertIsNone(core.detect_client(env={}))
        self.assertEqual(core.detect_client(env={'CLAUDECODE': '1', 'CLAUDE_CODE_ENTRYPOINT': 'cli'}),
                         dict(client='claude', mode='auto', session=None))
        self.assertEqual(core.detect_client(env={'ANTIGRAVITY_AGENT': '1'})['client'], 'agy')
        env = dict(CODEX_THREAD_ID='thread', CLAUDECODE='1', ANTIGRAVITY_AGENT='1')
        codex = dict(client='codex', mode='manual', session=core.digest('codex:thread')[:16])
        self.assertEqual(core.detect_client(env=env), codex)
        env.update(ARC_CLIENT='agy', ANTIGRAVITY_CONVERSATION_ID='chat')
        self.assertEqual(core.detect_client(env=env), dict(client='agy', mode='auto', session=core.digest('agy:chat')[:16]))
        self.assertEqual(core.detect_client('codex', env), codex)
        self.assertIsNone(core.detect_client('claude', env)['session'])
        self.assertFalse(core.owner_matches(codex, None))
        self.assertFalse(core.owner_matches(codex, core.detect_client('codex', {})))
        agent = self.call('claim_owner', None)
        self.assertTrue(core.owner_matches(agent, None))
        self.assertEqual(self.call('claim_owner', None)['generation'], agent['generation'] + 1)
        self.assertEqual((self.root / core.ARC / 'owner.json').stat().st_mode & 0o777, 0o600)

    def test_manual_queue(self):
        self.call('claim_owner', core.detect_client('codex', {}))
        idle = dict(st='manual', n=0, since=None, mode='manual', pending=0, stale=0)
        self.assertEqual(self.state()['link'], idle)
        self.call('gaps', TOPIC, 'add', desc='漏洞甲')
        self.call('gaps', TOPIC, 'add', desc='漏洞乙')
        self.call('make_problems', TOPIC, dict(gap=self.state()['gaps'][0]['id']))
        self.call('quiz_start', TOPIC, 3)
        s = self.state()
        self.assertEqual(s['link'], dict(idle, pending=2, since=s['making']['since']))
        self.assertTrue(s['quiz']['queued'] and s['making']['queued'])
        self.assertEqual([g['queued'] for g in s['gaps']], [True, False])
        practice, quiz = self.call('take')['jobs']
        self.call('problem_progress', practice['id'], 1)
        stamp = self.call('local', 'jobs/' + practice['id'])['since']
        s = self.state()
        self.assertEqual(s['link'], dict(idle, st='busy', n=4, since=stamp))
        self.assertFalse(s['quiz']['queued'] or s['making']['queued'] or s['gaps'][0]['queued'])
        with patch('arc_core.time.time', return_value=core.time.time() + 601):
            self.assertEqual(self.state()['link'], dict(idle, stale=2))
        self.call('quiz_put', quiz['id'], questions(quiz))
        self.qid = s['quiz']['id']
        self.act('answer', 1, 0)
        self.act('grade')
        self.assertTrue(self.state()['quiz']['grading']['queued'])
        self.call('take')
        self.act('answer', 2, '待批')
        self.assertFalse(self.state()['quiz']['grading']['queued'])
        self.call('claim_owner', core.detect_client('agy', {}))
        self.assertTrue(self.state()['quiz']['grading']['queued'])

    def test_reclaim_problems(self):
        self.call('claim_owner', core.detect_client('claude', {}))
        self.call('make_problems', TOPIC, dict(n=3, range='都行', level='中', kind='都行'))
        original = self.job()
        claim = original.pop('claim')
        jid = original['id']
        row = self.register(batch=jid)
        path, excluded = '物理/problems/下一题.md', '物理/problems/其他题.md'
        for name in (path, excluded):
            (self.root / name).write_text('题目')
        with (self.root / core.INDEX).open('a') as f:
            for extra in [dict(problem_file=path), dict(problem_file='缺题'), dict(problem_file=excluded, answer_file='缺答案'),
                          dict(problem_file=excluded, batch='其他批次'), {}]:
                f.write(json.dumps(dict(row, **extra)) + '\n')
        self.call('problem_progress', jid, 2)
        before = self.call('local', 'jobs/' + jid)
        self.assertEqual(before['claim'], claim)
        self.assertEqual(before['data'], original)
        self.call('export')
        public = core.dumps(self.state()) + (self.root / 'dashboard.html').read_text()
        self.assertNotIn('"claim"', public)
        self.assertNotIn(claim, public)
        self.call('claim_owner', core.detect_client('codex', {}))
        after = self.call('local', 'jobs/' + jid)
        self.assertEqual(after, dict({k: v for k, v in before.items() if k not in ('by', 'gen', 'claim')}, st='new'))
        fresh = self.job()
        self.assertNotEqual(fresh.pop('claim'), claim)
        self.assertEqual(fresh, dict(original, done=2, done_files=sorted([path, row['problem_file']])))
        self.assertEqual(self.call('local', 'jobs/' + jid)['data'], original)

    def test_problem_validation_and_names(self):
        self.call('gaps', TOPIC, 'add', desc='漏项')
        gap = self.state()['gaps'][0]['id']
        self.call('make_problems', TOPIC, dict(gap=gap))
        job = self.job()
        self.assertNotIn('claim', job)
        data = dict(title='题:\\名\n甲', topics=['D-001'], difficulty='易', question_type='判断',
                    cognitive_level='理解', source='self', stem='题目', answer='解答')
        for invalid in [dict(title=' '), dict(topics=[]), dict(topics=['']), dict(topics=['D-002']),
                        dict(difficulty='低'), dict(question_type='填空'), dict(cognitive_level='其他'),
                        dict(source=''), dict(stem=None), dict(answer='')]:
            with self.subTest(invalid=invalid), self.assertRaises(core.Error):
                self.call('problem_put', job['id'], dict(data, **invalid))
        self.assertFalse((self.root / core.INDEX).exists())
        base = core.today() + '-题／／名 甲'
        p = self.folder / 'problems' / (base + '.md')
        a = self.root / '.local/answers' / (base + '-2.md')
        for path in (p, a):
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text('保留')
        for count in (1, 2):
            result = self.call('problem_put', job['id'], data)
            self.assertEqual(result['count'], count)
            for key in ('problem_file', 'answer_file'):
                self.assertEqual(Path(result[key]).name, f'{base}-{count + 2}.md')
        self.assertEqual([p.read_text(), a.read_text()], ['保留', '保留'])
        for line in (self.root / core.INDEX).read_text().splitlines():
            self.assertEqual(json.loads(line)['gap'], gap)

    def test_permissions(self):
        self.list.chmod(0o644)
        mask = os.umask(0o027)
        try:
            self.start(star=True)
            self.act('teach')
            self.call('export')
        finally:
            os.umask(mask)
        self.assertEqual(self.list.stat().st_mode & 0o777, 0o644)
        for f in (self.folder / 'gaps.md', self.root / 'dashboard.html', next((self.folder / 'concept-sessions').glob('*'))):
            self.assertEqual(f.stat().st_mode & 0o777, 0o640)
        for f in (self.root / core.ARC).rglob('*'):
            if f.is_file():
                self.assertEqual(f.stat().st_mode & 0o777, 0o600)

    def test_chat_batch(self):
        row = self.register(batch='c-20261226-1')
        for k in ('problem_file', 'answer_file'):
            row[k] = row[k].replace('题名', '另一题')
            (self.root / row[k]).write_text('# 另一题')
        with (self.root / core.INDEX).open('a') as f:
            f.write(json.dumps(row) + '\n')
        batch, = self.state()['batches']
        self.assertEqual((batch['id'], len(batch['items'])), ('c-20261226-1', 2))

    def test_goto(self):
        passed = dict(verdict=dict(ok=True, lead='对'), fold='会了')
        def verify(states, log, turns, titles):
            d = self.state()['drill']
            self.assertEqual([s['st'] for s in d['steps']], states.split())
            self.assertTrue(all(s['note'] == '跳过' for s in d['steps'] if s['st'] == 'skip'))
            self.assertEqual([e['name'] for e in d['log']], log)
            # 没答的这一问只在 q 里，不进来回
            self.assertEqual([t['text'] for t in d['turns']] + [d['q']], turns)
            headers = [line for line in path.read_text().splitlines() if line.startswith('## 第')]
            self.assertEqual(headers, [f'## 第 {i} 轮（{title}）' for i, title in enumerate(titles, 1)])

        row = self.drill()
        sid, path = row['id'], self.root / row['file']
        for v in (dict(ok=True), dict(ok=False, lead='错'), dict(ok=True, kind='teach', lead='先讲')):
            with self.assertRaises(core.Error):
                self.call('drill_add', sid, dict(verdict=v, fold='小结', ask='继续'))
        self.call('drill_add', sid, dict(**passed, goto='骨架', ask='写骨架'))
        titles = ['摸底', '终局：写骨架']
        verify('done now', ['摸底'], ['写骨架'], titles)
        self.call('drill_add', sid, dict(steps=3, verdict=dict(ok=False, text='缺一步'), goto=2, ask='请补第二步'))
        titles.append('第 2 步 / 共 3 步')
        verify('done skip now skip todo', ['摸底'], ['请补第二步'], titles)
        self.call('drill_add', sid, dict(**passed, ask='再写骨架'))
        verify('done skip done skip now', ['摸底', '第 2 步'], ['写骨架', '缺一步', '再写骨架'], titles + ['终局：写骨架'])

        row = self.drill()
        sid, path = row['id'], self.root / row['file']
        self.call('drill_add', sid, dict(**passed, steps=3, ask='第一步'))
        self.call('drill_add', sid, dict(**passed, goto='骨架', ask='写骨架'))
        verify('done done skip skip now', ['摸底', '第 1 步'], ['写骨架'], ['摸底', '第 1 步 / 共 3 步', '终局：写骨架'])

    def test_order(self):
        states = ['☐', '☐', '⚠', '待复验 @ 2021-01-01', OLD, '☑', PENDING, '☑']
        self.list.write_text('## 条目\n' + ''.join(concept(i, s, {1: 'D-002', 2: 'D-006'}.get(i, '')) for i, s in enumerate(states, 1)))
        self.call('quiz_start', TOPIC, 8, 'D-008')
        cs = self.job()['concepts']
        self.assertEqual([c['cid'] for c in cs], [f'D-{n:03}' for n in (8, 5, 4, 3, 2, 1)])
        self.assertEqual([c['mode'] for c in cs], ['复验'] * 3 + ['重测', '新题', '新题'])
        self.assertEqual([c['types'] for c in cs], [['fill']] * 3 + [['choice', 'fill']] * 3)

    def test_states(self):
        for state in ('☐', '⚠', OLD, PENDING, '☑'):
            for star in (True, False):
                with self.subTest(state=state, star=star):
                    self.list.write_text('## 条目\n' + concept(1, state))
                    new = state in ('☐', '⚠')
                    types = self.start('D-001', star)[0]['types']
                    expected = (['choice', 'fill'] + ['essay'] * star) if new else ['essay' if star else 'fill']
                    self.assertEqual(types, expected)
                    for n, t in enumerate(types, 1):
                        self.act('answer', n, {'choice': 1, 'fill': '隐秘写法', 'essay': '解释'}[t])
                        if t == 'essay':
                            self.grade(dict(key=f'D-001.{n}', ok=True))
                    self.assertIn('- 状态：' + (PENDING if new or state == PENDING else '☑'), self.list.read_text())
                    self.assertEqual(self.state()['quiz']['st'], 'done')
                    self.assertFalse(self.state()['gaps'])

    def test_fix_paths(self):
        for index, how in enumerate(('ok', 'bad', 'given', 'teach', 'review'), 1):
            with self.subTest(how=how):
                self.list.write_text('## 条目\n' + concept(1, OLD if how == 'review' else '☐'))
                self.start()
                if how == 'teach':
                    self.act('teach')
                elif how == 'review':
                    self.act('answer', 1, '错')
                    self.grade(wrong('D-001.1', None))
                    self.assertEqual(self.state()['quiz']['concepts'][0]['fixes'], [])
                else:
                    self.act('answer', 1, 0)
                    self.assertEqual(self.state()['quiz']['waiting'], 1)
                    self.act('answer', 2, '错')
                    job = self.job()
                    self.assertEqual([i['need'] for i in job['items']], ['fix', 'judge'])
                    with self.assertRaises(core.Error):
                        self.call('grade', job['id'], dict(items=[dict(key='D-001.1', ok=True)]))
                    for i in (1, 2):
                        self.call('grade', job['id'], dict(items=[wrong(f'D-001.{i}', FILL if i == 1 else ESSAY)]))
                    self.assertEqual(self.state()['today']['main'], 'fix')
                    self.act('fix', 1, '隐秘写法')
                    if how == 'given':
                        self.act('nofix')
                    else:
                        self.act('fix', 2, '订正文字')
                        self.grade(dict(key='D-001.2', ok=how == 'ok', lead='结果', why='原因'))
                state = self.state()
                self.assertEqual(state['quiz']['st'], 'done')
                self.assertEqual(len(state['gaps']), index)
                self.assertEqual(state['gaps'][-1]['desc'], '说不清：名称1' if how == 'teach' else '漏了一项')
                self.assertIn('- 状态：' + (PENDING if how == 'ok' else '⚠'), self.list.read_text())

    def test_partial(self):
        self.start(star=True)
        self.act('skip')
        self.assertEqual(self.state()['quiz']['order'][-1], 'D-001.1')
        self.act('answer', 2, '隐秘写法')
        self.act('drop', 3)
        self.act('stop')
        self.assertIn('状态：☐', self.list.read_text())
        self.assertEqual(self.start()[0]['types'], ['choice', 'essay'])
        self.act('answer', 1, 0)
        self.act('grade')
        self.grade(wrong('D-001.1'))
        self.act('quit')
        self.act('nofix')
        self.assertEqual(len(self.state()['gaps']), 1)
        self.assertIn('状态：☐', self.list.read_text())
        self.assertEqual(self.start()[0]['types'], ['essay'])
        self.act('answer', 1, '解释')
        self.grade(dict(key='D-001.1', ok=True))
        self.assertIn('状态：⚠', self.list.read_text())

    def test_normalize(self):
        self.assertEqual(core.normalize('（Ｎ＋１／２）＊ＨＢＡＲ ／（ｍ　Ｏｍｅｇａ）'), core.normalize('(n+1/2)hbar/(m omega)'))
        latex = r'\left(n+\frac{1}{2}\right)\frac{\hbar}{m\omega}'
        self.assertEqual(core.normalize(latex), 'left(n+(1)/(2)right)(hbar)/(momega)')
        self.assertEqual(core.normalize(r'$\dfrac{a_{i}}{\frac{b}{c}}$'), '(a_i)/((b)/(c))')
        self.start()
        self.act('answer', 2, latex)
        self.assertEqual(self.state()['quiz']['concepts'][0]['items'][1]['st'], 'wait')

    def test_bad_questions(self):
        self.call('quiz_start', TOPIC, 3)
        j = self.job()
        for index, changes in [(0, dict(type='essay')), (0, dict(options=['甲', '乙'])), (0, dict(options=['Ａ', 'a', 'B'])),
                               (0, dict(right=3)), (0, dict(traps=[None] * 3)), (1, dict(accept=[])), (1, dict(accept=['a' * 41])),
                               (0, dict(stem='名称1')), (0, dict(options=['甲', '名称1', '丙'])), (0, dict(stem='隐秘写法')),
                               (0, dict(options=['甲', '隐秘写法', '丙'])), (1, dict(show='$缺配对'))]:
            data = questions(j)
            data['concepts'][0]['items'][index].update(changes)
            with self.subTest(changes=changes), self.assertRaises(core.Error):
                self.call('quiz_put', j['id'], data)
        self.assertEqual(self.state()['quiz']['st'], 'making')
        with self.assertRaises(core.Error):
            self.call('quiz_put', j['id'], dict(concepts=[]))
        data = questions(j)
        data['concepts'][0]['items'][1]['accept'] = ['乙']
        self.call('quiz_put', j['id'], data)

    def test_bytes_and_speed(self):
        raw = ('\ufeff# 物理\n\n## 条目\n' + ''.join(concept(i) for i in range(1, 627))).rstrip().replace('\n', '\r\n').encode()
        self.list.write_bytes(raw)
        s = self.state()
        self.assertEqual(s['today']['fresh'], 626)
        self.call('star', TOPIC, 'D-001', True)
        self.list.write_bytes(self.list.read_bytes().replace(b'| D-001 |', b'| D-001 | A |\r\n| D-001 |'))
        self.assertEqual(self.state()['concepts'][0]['why'], 'A；网页上标的')
        self.assertFalse(audit_concepts.audit(self.list, self.folder / 'notes')[0])
        self.call('star', TOPIC, 'D-001', False)
        before = self.list.read_bytes()
        self.assertNotIn(b'| D-001 |', before)
        self.assertTrue(before.endswith(raw.split(b'## ', 1)[1]))
        self.start()
        self.act('answer', 1, 1)
        self.act('answer', 2, '隐秘写法')
        self.assertEqual(self.list.read_bytes(), before.replace('状态：☐'.encode(), ('状态：' + PENDING).encode(), 1))

    def test_old_and_links(self):
        row = self.register()
        for folder in ('drills', 'concept-sessions'):
            (self.folder / folder).mkdir()
        (self.folder / 'concept-sessions/2020-01-01-旧.md').write_text('### 1. D-001 旧名称（新题）\n### 坏行')
        (self.folder / 'drills/坏.md').write_text('缺标记')
        old = self.folder / 'drills/2020-01-01-旧.md'
        old.write_text('<!-- arc-drill: passed -->\n# 答题：旧题\n- 来源：arc-examiner：题名\n## 第 1 轮（摸底）\n**你的回答**：算过了\n')
        (self.folder / 'gaps.md').write_text('坏行\n## 条目\n- 错 [D-001] @ 2019-01-01 · 手动\n坏行')
        state = self.state()
        self.assertEqual(len(state['errors']), 5)
        self.assertEqual(state['gaps'][0]['st'], 'done')
        self.assertIn('旧名称', str(state['activity']))
        gid = state['gaps'][0]['id']
        self.register(batch='j-1', gap=gid)
        self.call('gaps', TOPIC, 'edit', gid, '改写\n## 条目')
        self.assertEqual(self.state()['gaps'][0]['st'], 'done')
        self.call('gaps', TOPIC, 'delete', gid)
        self.assertFalse(self.state()['gaps'])
        self.assertEqual(self.state()['batches'][0]['items'][0]['level'], row['difficulty'])

    def test_replay(self):
        self.start()
        atomic = core.atomic
        def interrupt(path, data):
            if path == self.list:
                raise OSError('断电')
            atomic(path, data)
        with patch.object(core, 'atomic', interrupt), self.assertRaises(OSError):
            self.act('teach')
        self.assertEqual(len(self.state()['gaps']), 1)
        self.assertIn('状态：⚠', self.list.read_text())
        with self.assertRaises(core.Error):
            self.act('teach')
        self.assertEqual(len(self.state()['gaps']), 1)

    def test_quiz_manual_edits(self):
        self.start()
        self.act('answer', 1, 1)
        path = next((self.folder / 'concept-sessions').glob('*.md'))
        path.write_text('临时批注')
        self.act('answer', 2, '隐秘写法')
        self.assertIn('backups/', self.state()['errors'][0]['text'])
        path.write_text(path.read_text().replace('名称1', '改过的标题').replace('隐秘写法', '新的写法'))
        c = self.state()['quiz']['concepts'][0]
        self.assertEqual(c['name'], '改过的标题')
        self.assertEqual(c['items'][1]['answer'], '新的写法')

    def test_early_grading(self):
        self.start()
        self.act('answer', 1, 0)
        self.act('grade')
        self.grade(wrong('D-001.1'))
        self.assertNotIn('漏了一项', str(self.state()))
        self.act('answer', 2, '隐秘写法')
        self.assertEqual(len(self.state()['gaps']), 1)
        self.assertEqual(self.state()['today']['main'], 'fix')
        self.act('fix', 1, '隐秘写法')
        self.assertEqual(self.state()['quiz']['st'], 'done')

    def test_two_topics(self):
        other = self.root / '数学'
        other.mkdir()
        (other / 'concepts.md').write_text('## 条目\n' + concept(1, PENDING))
        with self.assertRaises(core.Error) as e:
            self.call('quiz_start', '数学', 3)
        self.assertEqual(e.exception.code, 'nothing')
        self.start()
        with self.assertRaises(core.Error) as e:
            self.call('quiz_start', TOPIC, 3)
        self.assertEqual(e.exception.code, 'busy')
        self.assertIsNone(self.call('state', '数学')['quiz'])
        self.call('quiz_start', '数学', 3, 'D-001')
        j = self.job()
        self.call('quiz_put', j['id'], questions(j))
        q = self.call('state', '数学')['quiz']
        self.call('quiz_action', 'answer', q['id'], 'D-001.1', answer='说错了')
        self.grade(wrong('D-001.1', None))
        self.assertIn('状态：⚠', (other / 'concepts.md').read_text())
        self.assertIn('状态：☐', self.list.read_text())
