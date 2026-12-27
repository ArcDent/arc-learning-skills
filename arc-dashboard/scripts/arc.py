#!/usr/bin/env python3
"""学习工作台命令。正文从标准输入读，标准输出只写 JSON。"""
import argparse
import json
import os
import re
import secrets
import sys
import time
from pathlib import Path

import arc_server as server
from arc_core import ARC, Error, WaiterReplaced, check, check_formulas, detect_client, dumps, locked, owner_matches, topics


class Parser(argparse.ArgumentParser):
    def error(self, message):
        self.exit(2, '命令或参数不对，请用 ' + self.prog + ' --help 查看用法\n')


def parse():
    common = Parser(add_help=False, allow_abbrev=False)
    common.add_argument('--root', default='.')
    common.add_argument('--client')
    common.add_argument('--claim')
    opts, rest = common.parse_known_args()
    p = Parser(description='学习工作台，在学习仓库根目录运行，或加 --root 路径。可用 --client 指定客户端，提交任务和报障时用 --claim 传入领取凭据')
    commands = p.add_subparsers(dest='cmd', required=True)
    op = commands.add_parser('open')
    op.add_argument('page', choices=server.PAGES, nargs='?', default='today')
    op.add_argument('--topic')
    op.add_argument('--no-browser', action='store_true')
    for cmd in ('wait', 'take', 'status', 'stop'):
        commands.add_parser(cmd)
    fail = commands.add_parser('fail')
    fail.add_argument('id')
    fail.add_argument('--msg', required=True)
    commands.add_parser('export').add_argument('--out')
    for cmd, actions in [('quiz', 'put grade said'), ('drill', 'start add show'), ('problems', 'put progress done')]:
        sub = commands.add_parser(cmd).add_subparsers(dest='action', required=True)
        for action in actions.split():
            arg = sub.add_parser(action)
            if action != 'start':
                arg.add_argument('id', nargs='?' if action in ('said', 'show') else None)
            if action == 'progress':
                arg.add_argument('count', type=int)
            if action == 'said':
                arg.add_argument('--topic')
    a = p.parse_args(rest)
    a.root = Path(opts.root).expanduser().resolve()
    a.caller = detect_client(opts.client)
    a.claim = opts.claim
    if not a.root.is_dir() or not (topics(a.root) or (a.root / ARC).is_dir() or (a.root / '.local/distill-index.jsonl').is_file()):
        p.exit(2, '请在学习仓库根目录运行，或者加 --root\n')
    return a


def receive(root, wait, caller=None):
    first = True
    wid = secrets.token_hex(8) if wait else None
    caller_ppid = os.getppid() if wait and os.name != 'nt' else None
    while True:
        with locked(root) as db:
            if not first and not owner_matches(db.local('owner'), caller):
                raise WaiterReplaced
            owner = db.check_owner(caller)
            if wait:
                if first:
                    gen = owner.get('generation', 0)
                    if owner.get('mode') == 'manual' or (caller and caller['mode'] == 'manual'):
                        raise Error('手动接单模式不支持 wait，请改用 take', 'usage')
                elif owner and (owner.get('generation', 0) != gen or owner.get('mode') == 'manual'):
                    raise WaiterReplaced
                waiter = db.local('waiter')
                if not first and waiter and (waiter.get('pid') != os.getpid() or waiter.get('wid') != wid):
                    raise WaiterReplaced
                if caller_ppid is not None and os.getppid() != caller_ppid:
                    if waiter.get('wid') == wid:
                        db.save('waiter', dict(beat=0))
                    print('启动等待命令的会话已结束', file=sys.stderr)
                    return 5
                if not server.running(db):
                    if waiter.get('wid') == wid:
                        db.save('waiter', {})
                    print('本机服务已退出，请重新打开工作台', file=sys.stderr)
                    return 3
                if not first and not waiter:
                    raise WaiterReplaced
            result = db.take(wait, first, owner, wid)
        if result is not None:
            print(dumps(result), flush=True)
            return 0
        first = False
        time.sleep(1)


def run(a):
    if a.cmd == 'stop':
        return server.stop(a.root)
    if a.cmd == 'open':
        ignored = a.root / '.gitignore'
        if not ignored.is_file() or not re.search(r'^/?\.local/?\s*$', ignored.read_text(encoding='utf-8'), re.M):
            print('请在 .gitignore 里加上 /.local/，避免把答案和令牌提交到仓库', file=sys.stderr)
        return server.open_page(a.root, a.page, a.topic, a.no_browser, a.caller)
    needs_input = (a.cmd == 'quiz' or (a.cmd == 'drill' and a.action != 'show')
                   or (a.cmd == 'problems' and a.action == 'put'))
    payload = sys.stdin.read() if needs_input else None
    with locked(a.root) as db:
        if a.cmd in ('fail', 'problems') or (a.cmd == 'quiz' and a.action != 'said'):
            db.check_owner(a.caller, a.id, a.claim)
        if payload is not None:
            try:
                data = json.loads(payload)
            except ValueError as e:
                raise Error('请从标准输入传入完整的 JSON') from e
            check(isinstance(data, dict), '请从标准输入传入一个 JSON 对象')
            if a.action != 'said':
                check_formulas({k: v for k, v in data.items() if a.cmd != 'drill' or k != 'answer'})
        if a.cmd == 'status':
            owner = db.local('owner')
            active = [k for k, s in db.sessions.items() if s['st'] not in ('done', 'passed', 'surrendered')]
            return dict(server=bool(server.running(db)), quiz=[k for k in active if k.startswith('q')],
                        drill=[k for k in active if k.startswith('d')], jobs=[k for k, j in db.jobs.items() if j['st'] == 'taken'],
                        pending=[k for k, j in db.jobs.items() if j['st'] == 'new'], client=owner.get('client'),
                        mode=owner.get('mode', 'auto'), owner_match=owner_matches(owner, a.caller))
        if a.cmd == 'fail':
            db.fail(a.id, a.msg)
        elif a.cmd == 'export':
            result = db.export(Path(a.out).expanduser().resolve() if a.out else None)
            for e in db.errors:
                print(f"{e['file']} 第 {e['line']} 行：{e['text']}", file=sys.stderr)
            return result
        elif a.cmd == 'problems':
            if a.action == 'put':
                return db.problem_put(a.id, data)
            db.problem_progress(a.id, getattr(a, 'count', None))
        elif a.cmd == 'quiz':
            if a.action == 'said':
                return db.said(a.id, data, a.topic)
            return {'put': db.quiz_put, 'grade': db.grade}[a.action](a.id, data)
        elif a.action == 'start':
            return db.drill_start(data)
        elif a.action == 'show':
            return db.drill_show(a.id)
        else:
            db.drill_add(a.id, data)


def main():
    try:
        a = parse()
        if a.cmd in ('wait', 'take'):
            return receive(a.root, a.cmd == 'wait', a.caller)
        print(dumps(run(a) or {'ok': True}))
        return 0
    except WaiterReplaced:
        print('当前会话或领取凭据已失效，请停止操作', file=sys.stderr)
        return 4
    except Error as e:
        print(str(e), file=sys.stderr)
        if e.code == 'usage':
            return 2
    except OSError as e:
        print(f'{e.filename} 读写不了，请检查路径和文件权限', file=sys.stderr)
    return 1


if __name__ == '__main__':
    sys.exit(main())
