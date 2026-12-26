import http.client
import json
import socket
import time
from unittest.mock import patch
from urllib.parse import urlencode

from test_core import Fixture, TOPIC, concept, questions
import arc_server
from arc_server import Handler, ThreadingHTTPServer


class ServerTests(Fixture):
    def setUp(self):
        super().setUp()
        # 沙箱不能监听端口，用成对套接字传真实的 HTTP 报文。
        s = self.server = ThreadingHTTPServer(('127.0.0.1', 32123), Handler, bind_and_activate=False)
        self.addCleanup(s.server_close)
        s.root, s.template, s.token, s.server_port = self.root, self.template, 'token', 32123
        self.headers = {'Host': '127.0.0.1:32123', 'X-Arc': '1', 'Cookie': 'arc_32123=token'}

    def request(self, path, data=None, headers=None):
        a, b = socket.socketpair()
        conn = http.client.HTTPConnection('127.0.0.1')
        conn.sock = a
        a.settimeout(3)
        self.server.process_request(b, ('127.0.0.1', 10000))
        try:
            conn.request('GET' if data is None else 'POST', path, None if data is None else json.dumps(data),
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
            self.assertEqual((self.root / '.local/arc/server.json').stat().st_mode & 0o777, 0o600)
            self.assertFalse(arc_server.open_page(self.root, 'quiz', TOPIC, True)['started'])
            self.server.last -= 14401

        self.server.handle_request = idle
        with patch.object(arc_server, 'ThreadingHTTPServer', bind):
            arc_server.serve(self.root)
            arc_server.serve(self.root)
        self.assertEqual(ports[1], ports[0] + 1)
        self.assertEqual(ports[:2], ports[2:])
        self.assertNotEqual(tokens[0], tokens[1])
        self.assertFalse(self.call('local', 'server'))
