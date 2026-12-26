# 工作台程序并进 arc-dashboard，不新增 skill

`npx skills update` 默认不装新增的 skill，单独做成一个新 skill，老用户更新后会缺共用程序。所以本机服务、给 Claude 用的命令和网页都放在 `arc-dashboard` 里，其他 skill 按同级目录引用它。
