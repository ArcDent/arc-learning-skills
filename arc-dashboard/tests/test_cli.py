import json
import os
import subprocess
import sys
import time
from unittest.mock import patch

from test_core import ESSAY, Fixture, SCRIPTS, TOPIC, concept, core, questions, wrong
import arc

ARC = [sys.executable, '-B', str(SCRIPTS / 'arc.py')]
ENV = {k: v for k, v in os.environ.items() if k != 'ARC_CLIENT' and not k.startswith(('ANTIGRAVITY_', 'CODEX_', 'CLAUDE'))}
SERVER = dict(pid=os.getpid(), port=32123, token='test', proto=arc.server.PROTO, inst='cli-test')
# 命令行测试的服务只写进程记录，不监听端口。探活报文由 test_server 单独验证。
OPEN = [sys.executable, '-B', '-c', '''
import sys
from unittest.mock import patch
sys.path.insert(0, sys.argv.pop(1))
import arc
with patch.object(arc.server, 'probe', return_value=True):
    sys.exit(arc.main())
''', str(SCRIPTS)]


class CliTests(Fixture):
    def cli(self, *args, data=None, code=0, env=None):
        p = subprocess.run((OPEN if 'open' in args else ARC) + list(args), input=json.dumps(data), text=True, cwd=self.root,
                           env={**ENV, **(env or {})}, capture_output=True, timeout=6)
        self.assertEqual(p.returncode, code, p.stderr)
        return p.stderr if code else json.loads(p.stdout)

    def test_client_options(self):
        signals = dict(CODEX_THREAD_ID='thread', CLAUDE_CODE_SESSION_ID='chat')
        for env in (signals, dict(ANTIGRAVITY_AGENT='1', CLAUDE_CODE_ENTRYPOINT='cli'), dict(ARC_CLIENT='bad')):
            self.assertIn('--client', self.cli('status', env=env, code=2))
        self.cli('status', '--client', 'bad', code=2)
        self.cli('status', '--client', '', code=2)
        self.assertIn('take', self.cli('wait', env=dict(ARC_CLIENT='', CODEX_THREAD_ID='thread'), code=2))
        self.assertIn('take', self.cli('wait', env=dict(signals, ARC_CLIENT='codex'), code=2))
        self.call('save', 'server', SERVER)
        opened = self.cli('--client', 'claude', 'open', '--no-browser', env=dict(signals, ARC_CLIENT='codex'))
        self.assertEqual(opened, dict(started=False, browser=False, client='claude', mode='auto', waiting=False,
                                      url='http://127.0.0.1:32123/?k=test&p=today'))
        self.assertTrue(self.cli('status', '--client', 'claude', env=signals)['owner_match'])
        self.assertFalse(self.cli('status', '--client', 'claude')['owner_match'])
        self.assertIn('会话标识', self.cli('take', code=2))

    def test_missing_session(self):
        self.call('save', 'server', SERVER)
        codex, other = dict(CODEX_THREAD_ID='a'), dict(CODEX_THREAD_ID='b')
        self.cli('open', '--no-browser', env=codex)
        self.call('quiz_start', TOPIC, 3)
        for args in (['take'], ['take', '--client', 'codex']):
            self.assertIn('exec_command', self.cli(*args, code=2))
        self.assertIn('停止操作', self.cli('take', env=other, code=4))
        self.cli('take', '--client', 'claude', code=4)
        # 重新接管时也没带会话标识，换回带标识的命令仍能领到原来的任务。
        self.cli('open', '--no-browser', '--client', 'codex')
        self.assertIn('exec_command', self.cli('take', code=2))
        job, = self.cli('take', env=codex)['jobs']
        self.assertIn('exec_command', self.cli('quiz', 'put', job['id'], '--claim', job['claim'], data=questions(job), code=2))
        self.cli('quiz', 'put', job['id'], '--claim', job['claim'], env=codex, data=questions(job))

    def test_wait_replaced_without_session(self):
        self.call('save', 'server', SERVER)
        self.cli('open', '--no-browser')
        old = subprocess.Popen(ARC + ['wait'], cwd=self.root, env=ENV, stderr=subprocess.PIPE, text=True)
        try:
            for _ in range(60):
                if self.call('local', 'waiter').get('pid') == old.pid:
                    break
                time.sleep(.05)
            self.cli('open', '--no-browser', env=dict(CODEX_THREAD_ID='a'))
            self.assertIn('停止操作', old.communicate(timeout=5)[1])
            self.assertEqual(old.returncode, 4)
        finally:
            old.kill()
            old.wait()

    def test_switch_clients(self):
        self.call('save', 'server', SERVER)
        claude = dict(CLAUDE_CODE_SESSION_ID='chat')
        codex = dict(CODEX_THREAD_ID='thread')
        agy = dict(ANTIGRAVITY_CONVERSATION_ID='dialog')
        self.cli('open', '--no-browser', env=claude)
        owner = self.call('local', 'owner')
        self.assertFalse(self.cli('open', '--no-browser', env=claude)['waiting'])
        old = subprocess.Popen(ARC + ['wait'], cwd=self.root, env={**ENV, **claude}, stderr=subprocess.PIPE, text=True)
        try:
            for _ in range(60):
                waiter = self.call('local', 'waiter')
                if waiter.get('pid') == old.pid:
                    break
                time.sleep(.03)
            self.assertEqual(waiter['gen'], owner['generation'])
            self.assertEqual(len(waiter['wid']), 16)
            self.assertTrue(self.cli('open', 'quiz', '--no-browser', env=claude)['waiting'])
            self.assertEqual(self.call('local', 'owner'), owner)
            self.assertEqual(self.call('local', 'waiter')['wid'], waiter['wid'])
            self.assertFalse(self.cli('open', '--no-browser', env=codex)['started'])
            self.assertFalse(self.call('local', 'waiter'))
            self.call('quiz_start', TOPIC, 3)
            _, err = old.communicate(timeout=4)
            self.assertEqual(old.returncode, 4)
            self.assertIn('停止操作', err)
        finally:
            if old.poll() is None:
                old.kill()
                old.communicate()
        status = self.cli('status', env=claude)
        self.assertEqual((status['client'], status['mode'], status['owner_match']), ('codex', 'manual', False))
        jid, = status['pending']
        self.cli('wait', env=claude, code=4)
        self.cli('wait', env=codex, code=2)
        j, = self.cli('take', env=codex)['jobs']
        self.assertEqual(j['id'], jid)
        self.cli('open', 'practice', '--no-browser', env=codex)
        job = self.call('local', 'jobs/' + jid)
        self.assertEqual((job['st'], job['gen'], job['by']), ('taken', 2, 'codex'))
        for env in (agy, claude):
            self.assertFalse(self.cli('open', '--no-browser', env=env)['started'])
            self.assertEqual(self.cli('status', env=env)['pending'], [jid])
            self.cli('wait', env=codex, code=4)
            fresh, = self.cli('take', env=env)['jobs']
            self.assertNotEqual(fresh['claim'], j['claim'])
            self.assertEqual(fresh, dict(j, claim=fresh['claim']))
            j = fresh

    def test_session_isolation(self):
        self.call('save', 'server', SERVER)
        self.call('quiz_start', TOPIC, 3)
        for var in ('CLAUDE_CODE_SESSION_ID', 'ANTIGRAVITY_CONVERSATION_ID', 'CODEX_THREAD_ID'):
            old, new = {var: 'old'}, {var: 'new'}
            self.cli('open', '--no-browser', env=old)
            self.cli('open', '--no-browser', env=new)
            self.cli('take', env=old, code=4)
            j, = self.cli('take', env=new)['jobs']
        self.call('make_problems', TOPIC, dict(n=1, range='都行', level='中', kind='都行'))
        j, practice = self.cli('take', env=new)['jobs']
        jid, pid = j['id'], practice['id']
        self.register(batch=pid)
        for args in [('quiz', 'put', jid), ('problems', 'progress', pid, '1'), ('problems', 'done', pid),
                     ('fail', jid, '--msg', '旧会话')]:
            claim = practice['claim'] if args[0] == 'problems' else j['claim']
            self.assertIn('停止操作', self.cli(*args, '--claim', claim, env=old, data=questions(j), code=4))
        self.assertEqual(set(self.cli('status', env=new)['jobs']), {jid, pid})
        self.assertEqual(self.state()['making']['n'], 0)
        job = self.call('local', 'jobs/' + jid)
        self.call('save', 'jobs/' + jid, dict(job, gen=job['gen'] - 1))
        self.cli('fail', jid, '--msg', '旧任务', '--claim', j['claim'], env=new, code=4)

    def test_partial_grade_takeover(self):
        self.start(star=True)
        self.call('save', 'server', SERVER)
        old, new = dict(CLAUDE_CODE_SESSION_ID='chat'), dict(CODEX_THREAD_ID='thread')
        self.cli('open', '--no-browser', env=old)
        owner = self.call('local', 'owner')
        self.act('answer', 1, 1)
        self.act('answer', 2, '等批')
        self.cli('quiz', 'said', data=dict(text='照片内容', photo=True), env=new)
        data = dict(topic=TOPIC, title='求和', source='试卷', problem='算一算', ask='先做什么')
        sid = self.cli('drill', 'start', data=data, env=new)['id']
        self.cli('drill', 'add', sid, data=dict(answer=dict(text='拆开')), env=new)
        self.assertEqual(self.cli('drill', 'show', sid, env=new)['drill']['st'], 'wait')
        self.assertEqual(self.call('local', 'owner'), owner)
        job, = self.cli('take', env=old)['jobs']
        self.assertEqual(len(job['items']), 2)
        self.cli('quiz', 'grade', job['id'], '--claim', job['claim'], env=old, data=dict(items=[dict(key='D-001.2', ok=True)]))
        self.cli('open', '--no-browser', env=new)
        last = dict(items=[dict(key='D-001.3', ok=True)])
        self.cli('quiz', 'grade', job['id'], '--claim', job['claim'], env=old, data=last, code=4)
        fresh, = self.cli('take', env=new)['jobs']
        self.assertNotEqual(fresh['claim'], job['claim'])
        self.assertEqual(fresh, dict(job, items=job['items'][1:], claim=fresh['claim']))
        self.cli('quiz', 'grade', job['id'], '--claim', fresh['claim'], env=new, data=last)
        self.assertEqual(self.state()['quiz']['st'], 'done')

    def test_claim_round_trip(self):
        self.call('save', 'server', SERVER)
        a, b = dict(CODEX_THREAD_ID='a'), dict(CLAUDE_CODE_SESSION_ID='b')
        self.cli('open', '--no-browser', env=a)
        self.call('quiz_start', TOPIC, 3)
        job, = self.cli('take', env=a)['jobs']
        jid, claim = job['id'], job['claim']
        self.assertRegex(claim, r'^[0-9a-f]{16}$')
        self.cli('open', '--no-browser', env=b)
        self.cli('open', '--no-browser', env=a)
        for st in ('new', 'taken'):
            if st == 'taken':
                fresh, = self.cli('take', env=a)['jobs']
                self.assertNotEqual(claim, fresh['claim'])
            self.cli('quiz', 'put', jid, '--claim', claim, env=a, data=questions(job), code=4)
            self.cli('fail', jid, '--msg', '过时', '--claim', claim, env=a, code=4)
            self.assertEqual(self.call('local', 'jobs/' + jid)['st'], st)
        self.cli('quiz', 'put', jid, env=a, data=questions(job), code=4)
        self.cli('--claim', fresh['claim'], 'quiz', 'put', jid, env=a, data=questions(job))
        self.cli('open', '--no-browser', env=b)
        self.cli('quiz', 'put', jid, '--claim', claim, env=b, data=questions(job), code=1)
        self.cli('fail', 'missing', '--msg', '不存在', env=b, code=1)

    def test_problems_put(self):
        self.call('claim_owner', None)
        self.call('make_problems', TOPIC, dict(n=1, range='都行', level='中', kind='都行'))
        old, = self.cli('take')['jobs']
        job, = self.cli('take')['jobs']
        self.assertNotEqual(old['claim'], job['claim'])
        data = dict(title='题/名', topics=['D-001', '清单外'], difficulty='中', question_type='计算',
                    cognitive_level='应用', source='材料\n第 1 页', stem='求值', answer='## 参考答案\n\n私有答案')
        index = self.root / core.INDEX
        index.parent.mkdir(parents=True)
        index.write_text('{"旧行":1}')
        args = ('problems', 'put', job['id'], '--claim')
        self.cli(*args, old['claim'], data=data, code=4)
        self.assertFalse((self.folder / 'problems').exists())
        self.assertEqual(list(index.parent.iterdir()), [index])
        self.assertEqual(index.read_text(), '{"旧行":1}')
        result = self.cli(*args, job['claim'], data=data)
        day = core.today()
        pfile, afile = f'物理/problems/{day}-题／名.md', f'.local/answers/{day}-题／名.md'
        self.assertEqual(result, dict(problem_file=pfile, answer_file=afile, count=1, total=1))
        header = (f'# 题/名\n\n- 日期：{day}\n- 考点：D-001 名称1、清单外\n- 难度：中\n- 题型：计算\n'
                  '- 认知层级：应用\n- 来源：材料 第 1 页\n\n')
        self.assertEqual((self.root / pfile).read_text(), header + '## 题目\n\n求值\n')
        self.assertEqual((self.root / afile).read_text(), header + data['answer'] + '\n')
        previous, row = index.read_text().splitlines()
        self.assertEqual(previous, '{"旧行":1}')
        self.assertEqual(json.loads(row), dict(date=day, topic=TOPIC, topics=data['topics'], difficulty='中',
                         question_type='计算', cognitive_level='应用', source='材料 第 1 页', problem_file=pfile,
                         answer_file=afile, batch=job['id'], reason=job['reason']))
        self.assertEqual(self.state()['making']['n'], 1)
        self.assertIn('problems done', self.cli(*args, job['claim'], data=data, code=1))
        self.assertEqual(index.read_text().splitlines(), [previous, row])
        self.cli('problems', 'progress', job['id'], '1', '--claim', job['claim'])
        self.cli('problems', 'done', job['id'], '--claim', job['claim'])
        self.assertIsNone(self.state()['making'])

    def test_stop_running_wait(self):
        self.call('save', 'server', dict(pid=os.getpid()))
        with subprocess.Popen(ARC + ['wait'], cwd=self.root, env=ENV, stderr=subprocess.PIPE, text=True) as proc:
            for _ in range(60):
                if self.call('local', 'waiter').get('pid') == proc.pid:
                    break
                time.sleep(.03)
            waiter = self.call('local', 'waiter')
            self.cli('stop')
            _, err = proc.communicate(timeout=4)
            self.assertEqual(waiter['pid'], proc.pid)
            self.assertEqual(proc.returncode, 3)
            self.assertIn('已退出', err)

    def test_wait_stopped(self):
        owner = self.call('claim_owner', None)
        self.call('quiz_start', TOPIC, 3)
        self.assertIn('已退出', self.cli('wait', code=3))
        jid, = self.cli('status')['pending']
        self.cli('take')
        self.call('save', 'waiter', dict(pid=os.getpid(), wid='old'))
        self.cli('stop')
        self.assertFalse(self.call('local', 'waiter'))
        self.assertEqual(self.call('local', 'owner'), owner)
        self.cli('wait', code=3)
        self.assertEqual(self.cli('status')['jobs'], [jid])

    def test_wait_replaced_same_pid(self):
        def replace(_):
            with core.locked(self.root) as db:
                other.update(db.local('waiter'))
                if change == 'wid':
                    other['wid'] = 'other'
                    db.save('waiter', other)
                else:
                    db.save('owner', dict(owner, generation=owner['generation'] + 1))
                db.save('server', {})

        for change in ('wid', 'generation'):
            owner = self.call('claim_owner', None)
            self.call('save', 'server', dict(pid=os.getpid()))
            other = {}
            with self.subTest(change=change), patch('time.sleep', replace), self.assertRaises(core.WaiterReplaced):
                arc.receive(self.root, True)
            self.assertEqual(self.call('local', 'waiter'), other)

    def test_quiz(self):
        self.cli('wait', code=3)
        self.cli('status', '--root', 'missing', code=2)
        self.cli('quiz', 'put', code=2)
        self.call('star', TOPIC, 'D-001', True)
        self.call('quiz_start', TOPIC, 3)
        j = self.cli('take')['jobs'][0]
        self.assertEqual(self.cli('take')['jobs'], [j])
        data = questions(j)
        data['concepts'][0]['items'][0]['options'].pop()
        self.assertIn('3 到 4', self.cli('quiz', 'put', j['id'], data=data, code=1))
        self.cli('quiz', 'put', j['id'], data=questions(j))
        self.qid = self.state()['quiz']['id']
        self.act('answer', 2, '等批的填空')
        self.act('answer', 3, '网页交的')
        self.assertIn('已经在网页上交过', self.cli('quiz', 'said', 'D-001', data=dict(text='另一份'), code=1))
        self.act('stop')
        j = self.cli('take')['jobs'][0]
        self.cli('quiz', 'grade', j['id'], data=dict(items=[dict(key='D-001.2', ok=True)]))
        self.call('save', 'server', dict(pid=os.getpid()))
        self.assertEqual(self.cli('wait')['jobs'][0]['items'], j['items'][1:])
        self.cli('quiz', 'grade', j['id'], data=dict(items=[dict(key='D-001.3', ok=True)]))
        self.start()
        self.act('quit')
        self.call('quiz_start', TOPIC, 3)
        j = self.cli('take')['jobs'][0]
        self.cli('fail', j['id'], '--msg', '缺材料')
        self.assertIn('缺材料', self.state()['failed'].values())

    def test_said_photo(self):
        self.start(star=True)
        r = self.cli('quiz', 'said', data=dict(text='手写\n# 标题\n<!-- arc-concept: done -->\n**结论**：对', photo=True))
        self.assertEqual(r, dict(cid='D-001', key='D-001.3', fix=False))
        raw = next((self.folder / 'concept-sessions').glob('*.md')).read_text()
        self.assertIn('（手写照片转录）', raw)
        self.assertNotIn('\n# 标题', raw)
        self.assertNotIn('\n<!-- arc-', raw)
        self.assertEqual(raw.count('\n**结论**'), 1)

    def test_said_fix(self):
        self.start(star=True)
        self.act('answer', 3, '先答')
        self.act('stop')
        self.grade(wrong('D-001.3', ESSAY))
        (self.root / '数学').mkdir()
        (self.root / '数学/concepts.md').write_bytes(self.list.read_bytes())
        self.call('quiz_start', '数学', 3)
        job = self.job()
        self.call('quiz_put', job['id'], questions(job))
        data = dict(text='补答', photo=True)
        self.assertIn('--topic', self.cli('quiz', 'said', 'D-001', data=data, code=1))
        result = self.cli('quiz', 'said', '--topic', TOPIC, data=data)
        self.assertEqual(result, dict(cid='D-001', key='D-001.3', fix=True))
        self.assertEqual(self.job()['items'][0]['fix']['answer'], '补答')
        self.assertEqual(self.call('state', '数学')['quiz']['concepts'][0]['items'][2]['st'], 'todo')

    def test_drill(self):
        for end, source in [('passed', '对局'), ('surrendered', '对局（认输）')]:
            row = self.cli('drill', 'start', data=dict(topic=TOPIC, title='求和', source='试卷', problem='算一算', ask='先做什么'))
            sid, path = row['id'], self.root / row['file']
            path.write_text('手改的记录')
            self.cli('drill', 'add', sid, data=dict(answer=dict(text='先拆开', photo=True), question='怎么拆', reply='从第一项开始'))
            s = self.state()
            self.assertEqual(s['drill']['st'], 'wait')
            self.assertTrue(s['drill']['turns'][1]['photo'])
            self.assertIn('backups/', str(s['errors']))
            self.assertIn('手改的记录', [f.read_text() for f in (self.root / core.ARC / 'backups').glob('*')])
            passed = dict(verdict=dict(ok=True, kind='verdict', lead='对。', text=''), fold='想到了')
            self.cli('drill', 'add', sid, data=passed, code=1)
            self.cli('drill', 'add', sid, data=dict(**passed, ask='下一步呢', steps=1))
            self.cli('drill', 'add', sid, data=dict(**passed, answer=dict(text='计算'), ask='写骨架'))
            d = self.cli('drill', 'show')['drill']
            self.assertEqual(len(d['log']), 2)
            self.assertEqual(d['steps'][-1]['name'], '写骨架')
            result = dict(state=end, bones=['拆开', '计算'], text='结束', gaps=[dict(cid='D-001', desc='不熟')])
            self.cli('drill', 'add', sid, data=dict(end=result, answer=dict(text='分步做')))
            self.cli('drill', 'add', sid, data=dict(end=result), code=1)
            raw = path.read_text()
            for part in (f'<!-- arc-drill: {end} -->', '（手写照片转录）', '**学生提问**：怎么拆', '终局：写骨架', '2. 计算', '收尾结论：结束'):
                self.assertIn(part, raw)
            state = self.state()
            self.assertEqual(state['drill']['st'], end)
            self.assertEqual(state['gaps'][-1]['from'], source)
            self.assertEqual(self.cli('drill', 'show', sid)['drill'], state['drill'])
        self.assertEqual(len(self.state()['gaps']), 2)

    def test_two_writers(self):
        self.list.write_text('## 条目\n' + ''.join(concept(i) for i in range(1, 21)))
        script = '''
import sys
from pathlib import Path
sys.path.insert(0, sys.argv[1])
from arc_core import locked
for n in range(int(sys.argv[2]), 21, 2):
    with locked(Path.cwd()) as db:
        db.star('物理', f'D-{n:03}', True)
        db.gaps('物理', 'add', desc=str(n))
'''
        procs = [subprocess.Popen([sys.executable, '-B', '-c', script, str(SCRIPTS), str(i)], cwd=self.root) for i in (1, 2)]
        for p in procs:
            self.assertEqual(p.wait(5), 0)
        s = self.state()
        self.assertEqual(len({g['desc'] for g in s['gaps']}), 20)
        self.assertTrue(all(c['star'] for c in s['concepts']))

    def test_waiters(self):
        self.call('save', 'server', dict(pid=os.getpid()))
        with subprocess.Popen(ARC + ['wait'], cwd=self.root, env=ENV) as old:
            for _ in range(60):
                if self.call('local', 'waiter').get('pid') == old.pid:
                    break
                time.sleep(.03)
            self.assertEqual(self.state()['link']['st'], 'on')
            self.call('quiz_start', TOPIC, 3)
            first = self.cli('wait')
            self.assertEqual(old.wait(4), 4)
            self.assertEqual(self.cli('wait'), first)
            self.assertEqual(self.call('take', True, True), first)
            self.assertEqual(self.state()['link']['st'], 'busy')
            jid = self.cli('status')['jobs'][0]
            with core.locked(self.root) as db:
                job = db.jobs[jid]
                job['since'] = (core.datetime.now().astimezone() - core.timedelta(minutes=11)).isoformat()
                db.save('jobs/' + jid, job)
                db.save('waiter', dict(beat=core.time.time() - 660))
            self.assertEqual(self.state()['link']['st'], 'off')
            self.cli('stop')
            self.assertFalse(self.cli('status')['server'])

    def test_lost_backslash(self):
        self.call('save', 'server', SERVER)
        env = dict(CODEX_THREAD_ID='a')
        self.cli('open', '--no-browser', env=env)
        self.call('quiz_start', TOPIC, 1)
        job, = self.cli('take', env=env)['jobs']
        put = ('quiz', 'put', job['id'], '--claim', job['claim'])
        for bad in ('$\x0bec P$', '$-ihbar$', '$-i\nabla$', '$\x0crac12$', '$\theta$', '$|p\rangle$', '$\x08eta$', '$$x\nabla$$'):
            data = questions(job)
            data['concepts'][0]['items'][1]['show'] = bad
            err = self.cli(*put, env=env, data=data, code=1)
            self.assertIn('concepts[0].items[1].show', err, repr(bad))
            self.assertIn('反斜杠', err)
        data = questions(job)
        data['concepts'][0]['items'][1]['show'] = r'$\hbar\text{ 和 omega}$，$$\begin{aligned}' + '\n' + r'a&=\nabla\end{aligned}$$'
        self.cli(*put, env=env, data=data)
        drill = dict(topic=TOPIC, title='求和', source='试卷', problem='算 $\x0crac12$', ask='先做什么')
        self.assertIn('problem', self.cli('drill', 'start', env=env, data=drill, code=1))
        sid = self.cli('drill', 'start', env=env, data=dict(drill, problem=r'算 $\frac12$'))['id']
        # 学生自己写的原话照记，不替他改。
        self.cli('drill', 'add', sid, env=env, data=dict(answer=dict(text='$ihbar$')))
        self.assertIn('reply', self.cli('drill', 'add', sid, env=env, data=dict(reply='$ihbar$'), code=1))

    def test_link_before_connect(self):
        self.call('save', 'server', SERVER)
        chat = dict(CLAUDE_CODE_SESSION_ID='chat')
        link = lambda: self.state()['link']['st']
        later = lambda s: patch('arc_core.time.time', return_value=core.time.time() + s)
        self.assertEqual(link(), 'wait')
        self.cli('open', '--no-browser', env=chat)
        with later(3600):
            self.assertEqual(link(), 'wait')
        self.assertIsNone(self.call('take', True, True))
        self.assertEqual(link(), 'on')
        with later(20):
            self.assertEqual(link(), 'off')
            self.call('quiz_start', TOPIC, 3)
        with later(30):
            job, = self.call('take', True, True)['jobs']
        self.assertEqual(link(), 'busy')
        # 批了很久才交，刚交完、还没重新等待时也算在线。
        with core.locked(self.root) as db:
            db.save('waiter', dict(db.local('waiter'), beat=core.time.time() - 300))
        self.cli('quiz', 'put', job['id'], '--claim', job['claim'], env=chat, data=questions(job))
        self.assertEqual(link(), 'on')
        with later(20):
            self.assertEqual(link(), 'off')
        self.cli('open', '--no-browser', env=chat)
        self.assertEqual(link(), 'wait')

    def test_wait_loses_caller(self):
        if os.name == 'nt':
            self.skipTest('Windows 不检查父进程')
        self.call('save', 'server', dict(pid=os.getpid()))
        with patch('os.getppid', side_effect=[11, 11, 22]), patch('time.sleep', side_effect=lambda _: self.call('quiz_start', TOPIC, 3)):
            self.assertEqual(arc.receive(self.root, True), 5)
        self.assertEqual(self.state()['link']['st'], 'off')
        self.assertFalse(self.cli('status')['jobs'])
        self.assertEqual(self.job()['type'], 'make_quiz')

    def test_quiet_second(self):
        self.call('save', 'server', dict(pid=os.getpid()))
        self.start()
        self.act('answer', 1, 0)
        self.act('grade')
        later = time.time() + 2
        with patch('arc_core.time.time', return_value=later):
            self.act('answer', 2, '另一种写法')
        with patch('arc_core.time.time', return_value=later + .9):
            self.assertIsNone(self.call('take', True, True))
        with patch('arc_core.time.time', return_value=later + 1):
            jobs = self.call('take', True)['jobs']
        self.assertEqual(len(jobs), 1)
        self.assertEqual([i['need'] for i in jobs[0]['items']], ['fix', 'judge'])
