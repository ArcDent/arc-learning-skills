import http.client
import json
import os
import socket
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import Mock, patch
from urllib.parse import urlencode

from test_core import Fixture, TOPIC, concept, core, questions
import arc_server
from arc_server import Handler, ThreadingHTTPServer


class ServerTests(Fixture):
    def setUp(self):
        super().setUp()
        # 沙箱不能监听端口，用成对套接字传真实的 HTTP 报文。
        s = self.server = ThreadingHTTPServer(('127.0.0.1', 32123), Handler, bind_and_activate=False)
        self.addCleanup(s.server_close)
        s.root, s.template, s.token, s.server_port = self.root, self.template, 'token', 32123
        s.inst, s.last = 'instance', 10
        self.info = dict(pid=os.getpid(), port=s.server_port, token=s.token, proto=arc_server.PROTO, inst=s.inst)
        self.headers = {'Host': '127.0.0.1:32123', 'X-Arc': '1', 'Cookie': 'arc_32123=token'}

    def request(self, path, data=None, headers=None):
        a, b = socket.socketpair()
        conn = http.client.HTTPConnection('127.0.0.1')
        conn.sock = a
        a.settimeout(3)
        self.server.process_request(b, ('127.0.0.1', 10000))
        try:
            # 自己指定长度的请求不发正文，服务一看长度就断开，再发会偶尔报管道断开。
            body = None if data is None or 'Content-Length' in (headers or {}) else json.dumps(data)
            conn.request('GET' if data is None else 'POST', path, body,
                         {**self.headers, **(headers or {})})
            response = conn.getresponse()
            body = response.read().decode()
            return response, json.loads(body) if response.getheader('Content-Type').startswith('application/json') else body
        finally:
            conn.close()

    def api(self, route, **fields):
        result = self.request('/api/' + route, fields)[1]
        self.assertTrue(result['ok'], result)
        return result

    def test_http(self):
        r, _ = self.request('/?k=token&p=quiz', headers={'Cookie': ''})
        self.assertEqual(r.getheader('Location'), '/#quiz')
        self.assertIn('arc_32123=token; Path=/; HttpOnly; SameSite=Strict', r.getheader('Set-Cookie'))
        self.assertEqual(self.request('/', headers={'Cookie': ''})[0].status, 403)
        self.assertIn('{"mode":"live"}', self.request('/')[1])
        for fields in [{'Cookie': ''}, {'Host': 'other'}, {'Origin': 'http://localhost:32123'}, {'X-Arc': ''}]:
            r, body = self.request('/api/state', headers=fields)
            self.assertGreaterEqual(r.status, 400)
            self.assertEqual(body['code'], 'moved' if 'Cookie' in fields else 'bad')
        self.assertEqual(self.request('/api/state?topic=../')[1]['code'], 'bad')
        self.assertEqual(self.request('/api/draft', {}, {'Content-Length': '262145'})[1]['code'], 'bad')
        s = self.request('/api/state')[1]['state']
        same = self.request('/api/state?rev=' + s['rev'])[1]
        self.assertEqual(set(same), {'ok', 'same', 'now', 'link'})
        self.assertTrue(same['same'])

    def test_public_client(self):
        s = self.request('/api/state')[1]['state']
        self.assertEqual(s['client'], core.CLIENTS['claude'])
        self.assertEqual(self.request('/', headers={'Cookie': ''})[1], '请在对话里运行 /arc-dashboard 打开')
        self.call('claim_owner', core.detect_client('agy', {}))
        agy = self.request('/api/state?rev=' + s['rev'])[1]['state']
        self.assertNotEqual(agy['rev'], s['rev'])
        self.assertEqual(agy['client'], core.CLIENTS['agy'])
        path = self.register()['problem_file']
        self.assertEqual(self.state()['batches'][0]['items'][0]['cmd'], '/arc-socratic-drill ' + path)
        owner = self.call('claim_owner', core.detect_client(env=dict(CODEX_THREAD_ID='private-thread')))
        state = self.request('/api/state')[1]['state']
        self.assertEqual(state['client'], dict(id='codex', label='Codex', prefix='$', mode='manual'))
        self.assertEqual(state['batches'][0]['items'][0]['cmd'], '$arc-socratic-drill ' + path)
        same = self.request('/api/state?rev=' + state['rev'])[1]
        self.assertEqual(set(same), {'ok', 'same', 'now', 'link'})
        self.assertEqual(same['link']['st'], 'manual')
        self.api('export')
        for secret in ('session', 'generation', 'private-thread', owner['session']):
            self.assertNotIn(secret, str((state, same)) + (self.root / 'dashboard.html').read_text())
        self.assertEqual(self.request('/', headers={'Cookie': ''})[1], '请在对话里运行 $arc-dashboard 打开')
        self.assertEqual(self.request('/api/state', headers={'Cookie': ''})[1]['msg'], '服务已重开，请回到对话重新打开工作台')
        self.assertEqual(self.request('/', headers={'Host': 'other'})[1]['msg'], '请用工作台给出的本机地址打开')

    def test_unauthenticated_owner_error(self):
        def denied():
            r, body = self.request('/', headers={'Cookie': ''})
            self.assertEqual(r.status, 403)
            self.assertEqual(body, '请在对话里运行 /arc-dashboard 打开')

        for raw in ('{', 'null', '{"client":[]}'):
            self.call('write', core.ARC + '/owner.json', raw)
            denied()
        with patch.object(core.Store, 'client_info', side_effect=PermissionError('无权读取 owner.json')):
            denied()

    def test_health_and_probe(self):
        r, body = self.request('/health', headers={'Cookie': '', 'X-Arc': ''})
        self.assertEqual(r.status, 200)
        self.assertEqual(body, dict(ok=True, proto=3, inst=self.server.inst))
        self.assertEqual(self.request('/health', headers={'Host': 'other'})[0].status, 400)
        for inst in (self.server.inst, 'other'):
            a, b = socket.socketpair()
            conn = http.client.HTTPConnection('127.0.0.1', self.server.server_port)
            conn.sock = a
            a.settimeout(3)
            self.server.process_request(b, ('127.0.0.1', 10000))
            with patch('http.client.HTTPConnection', return_value=conn) as connect:
                self.assertEqual(arc_server.probe(dict(self.info, inst=inst)), inst == self.server.inst)
                connect.assert_called_once_with('127.0.0.1', self.server.server_port, timeout=0.3)
        self.assertEqual(self.server.last, 10)
        with patch('http.client.HTTPConnection') as connect:
            response = connect.return_value.getresponse.return_value
            for status, data in [(403, body), (200, dict(body, proto=1)), (200, None)]:
                response.status, response.read.return_value = status, json.dumps(data)
                self.assertFalse(arc_server.probe(self.info))
            for error in (TimeoutError, ConnectionRefusedError, PermissionError):
                connect.side_effect = error
                self.assertEqual(arc_server.probe(self.info), error is PermissionError)
            self.assertFalse(arc_server.probe(dict(self.info, proto=1)))

    def test_bind_failures_preserve_owner(self):
        owner = self.call('claim_owner', core.detect_client('claude', {}))
        self.call('save', 'waiter', dict(wid='original'))
        self.call('save', 'server_error', dict(msg='上次的错误'))
        def start(cmd, **kwargs):
            name = cmd[-1]
            self.assertRegex(name, r'^server_error-[0-9a-f]{16}$')
            self.assertFalse(self.call('local', name))
            with self.assertRaises(core.Error):
                arc_server.serve(self.root, name)
            return Mock(poll=lambda: 1)

        for error, count, msg in [(PermissionError(), 1, '当前环境禁止监听本机端口'), (OSError('占用'), 20, '20 个端口')]:
            with patch.object(arc_server, 'ThreadingHTTPServer', side_effect=error) as bind, patch('subprocess.Popen', start):
                with self.assertRaisesRegex(core.Error, msg):
                    arc_server.open_page(self.root, 'quiz', TOPIC, True, core.detect_client('codex', {}))
            self.assertEqual(bind.call_count, count)
            self.assertEqual(self.call('local', 'owner'), owner)
            self.assertEqual(self.call('local', 'waiter'), dict(wid='original'))
            self.assertEqual(self.call('local', 'server_error'), dict(msg='上次的错误'))
            self.assertFalse(list((self.root / core.ARC).glob('server_error-*.json')))

    def test_concurrent_start_errors(self):
        barrier = threading.Barrier(2)
        def start(cmd, **kwargs):
            name = cmd[-1]
            self.call('save', name, dict(msg=name))
            barrier.wait(3)
            return Mock(poll=lambda: 1)

        def attempt():
            with self.assertRaises(core.Error) as e:
                arc_server.open_page(self.root, 'quiz', TOPIC, True)
            return str(e.exception)

        with patch('subprocess.Popen', start), ThreadPoolExecutor(2) as pool:
            results = [pool.submit(attempt) for _ in range(2)]
            messages = {result.result() for result in results}
        self.assertEqual(len(messages), 2)
        self.assertTrue(all(msg.startswith('server_error-') for msg in messages))
        self.assertFalse(list((self.root / core.ARC).glob('server_error-*.json')))

    def test_restart_old_or_unrelated_service(self):
        def start(cmd, **kwargs):
            self.assertFalse(self.call('local', 'server'))
            self.assertEqual(self.call('local', 'owner'), owner)
            self.call('save', 'server', self.info)
            return Mock(pid=os.getpid())

        for proto in (2, 3):
            owner = self.call('claim_owner', core.detect_client('claude', {}))
            self.call('save', 'server', dict(self.info, proto=proto, inst='old'))
            with patch.object(arc_server, 'probe', return_value=False) as probe, patch('time.sleep'), \
                    patch.object(arc_server, 'stop', wraps=arc_server.stop) as stop, patch('subprocess.Popen', start):
                result = arc_server.open_page(self.root, 'quiz', TOPIC, True, core.detect_client('codex', {}))
            self.assertEqual(stop.call_count, int(proto == 2))
            self.assertEqual(probe.call_count, int(proto == 3))
            self.assertTrue(result['started'])
            self.assertEqual(result['client'], 'codex')

    def test_service_changes_during_probe(self):
        def probe(info):
            if info['inst'] == 'old':
                self.call('save', 'server', self.info)
                return valid
            self.assertEqual(self.call('local', 'owner'), owner)
            return True

        for valid in (True, False):
            owner = self.call('claim_owner', None)
            self.call('save', 'server', dict(self.info, token='old', inst='old'))
            with patch.object(arc_server, 'probe', probe), patch('subprocess.Popen', side_effect=AssertionError):
                result = arc_server.open_page(self.root, 'quiz', TOPIC, True)
            self.assertFalse(result['started'])
            self.assertIn('?k=token', result['url'])

    def test_open_browser(self):
        def start(*args, **kwargs):
            self.call('save', 'server', self.info)
            return Mock(pid=os.getpid())

        with patch('subprocess.Popen', start), patch('webbrowser.open', return_value=True) as browser:
            result = arc_server.open_page(self.root, 'today', None, False)
            self.assertTrue(result['started'] and result['browser'])
            self.assertEqual(result['client'], 'agent')
            browser.assert_called_once_with(result['url'])
        with patch('webbrowser.open', side_effect=OSError), patch.object(arc_server, 'probe', return_value=True):
            self.assertFalse(arc_server.open_page(self.root, 'today', None, False)['browser'])

    def test_hidden_and_duplicate(self):
        self.list.write_text('## 条目\n' + concept(1) + concept(2, '⚠', 'D-001'))
        self.api('star', topic=TOPIC, cid='D-001', on=True)
        self.api('quiz/start', topic=TOPIC, size=3, focus='D-001')
        job = self.job()
        self.call('quiz_put', job['id'], questions(job))
        s = self.request('/api/state')[1]['state']
        for secret in ('名称1', '名称2', '误解甲', '隐秘写法', '标准答案', '评分细则', '"right": 1'):
            self.assertNotIn(secret, json.dumps(s, ensure_ascii=False))
        qid = s['quiz']['id']
        self.assertEqual(self.api('draft', quiz=qid, key='D-001.3', text='草稿'), {'ok': True})
        data = dict(quiz=qid, key='D-001.1', answer=0)
        state = self.api('quiz/answer', **data)['state']
        self.assertEqual(state['quiz']['concepts'][0]['items'][0]['right'], 1)
        self.assertNotIn('误解甲', str(state))
        self.assertEqual(self.request('/api/quiz/answer', data)[1]['code'], 'already')
        self.call('said', None, {'text': '照片内容', 'photo': True})
        data.update(key='D-001.3', answer='网页提交')
        self.assertEqual(self.request('/api/quiz/answer', data)[1]['code'], 'already')
        self.assertEqual(self.state()['quiz']['drafts']['D-001.3'], '草稿')

    def test_state_latency(self):
        self.list.write_text('## 条目\n' + ''.join(concept(i) for i in range(1, 627)))
        start = time.perf_counter()
        state = self.request('/api/state')[1]['state']
        self.assertLess(time.perf_counter() - start, .1)
        self.assertEqual(len(state['concepts']), 626)

    def test_key(self):
        row = self.register()
        url = '/api/answer?' + urlencode(dict(topic=TOPIC, id='题名'))
        self.assertEqual(self.request(url)[1]['code'], 'locked')
        sid = self.drill(row['problem_file'])['id']
        self.call('drill_add', sid, dict(answer=dict(text='作答')))
        self.assertTrue(self.state()['batches'][0]['items'][0]['done'])
        self.assertEqual(self.request(url)[1]['code'], 'locked')
        self.call('drill_add', sid, dict(end=dict(state='surrendered', text='讲解', bones=[], gaps=[])))
        self.assertEqual(self.request(url)[1]['text'], '私有答案')
        self.api('drill/seen', topic=TOPIC, id=sid)
        self.assertIsNone(self.state()['drill'])
        self.api('gaps/add', topic=TOPIC, desc='</script>')
        self.api('export')
        html = (self.root / 'dashboard.html').read_text()
        self.assertNotIn('私有答案', html)
        self.assertIn(r'\u003c/script>', html)

    def test_problems(self):
        self.api('problems/make', topic=TOPIC, range='重点', kind='证明', level='中', n=1)
        job = self.job()
        self.register(batch=job['id'])
        self.call('problem_progress', job['id'], 1)
        self.assertEqual(self.state()['making']['n'], 1)
        self.call('problem_progress', job['id'])
        self.assertIsNone(self.state()['making'])
        gid = self.api('gaps/add', topic=TOPIC, desc='漏项')['state']['gaps'][0]['id']
        self.api('problems/make', topic=TOPIC, gap=gid)
        self.assertEqual(self.job()['gapDesc'], '漏项')

    def test_port_and_idle(self):
        ports, tokens = [], []
        def bind(address, handler):
            host, port = address
            self.assertEqual(host, '127.0.0.1')
            ports.append(port)
            if len(ports) % 2:
                raise OSError('占用')
            return self.server

        def idle():
            info = self.call('local', 'server')
            tokens.append(info['token'])
            self.assertEqual(info['port'], ports[-1])
            self.assertEqual((info['proto'], info['inst']), (3, self.server.inst))
            self.assertRegex(info['inst'], r'^[0-9a-f]{16}$')
            self.assertEqual((self.root / '.local/arc/server.json').stat().st_mode & 0o777, 0o600)
            self.assertFalse(arc_server.open_page(self.root, 'quiz', TOPIC, True)['started'])
            self.server.last -= 14401

        self.server.handle_request = idle
        with patch.object(arc_server, 'ThreadingHTTPServer', bind), patch.object(arc_server, 'probe', return_value=True):
            arc_server.serve(self.root)
            arc_server.serve(self.root)
        self.assertEqual(ports[1], ports[0] + 1)
        self.assertEqual(ports[:2], ports[2:])
        self.assertNotEqual(tokens[0], tokens[1])
        self.assertFalse(self.call('local', 'server'))
