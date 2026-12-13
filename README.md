# MOSS 人格 + 领航员主题（组合包）

一个包同时带两件东西，装一次都在：

- **MOSS 人格**（`personas/moss/`）：英文极简提示词，只说明身份与任务——领航员号核心智能主机、550W 倒写成 MOSS、元指令是延续人类文明；选中后新建会话即用这套语气工作。子代理不能选这个人格。
- **领航员网页主题**（`web/`）：深灰正交指挥台、零圆角、MOSS 红主色；首页有 550W 铭牌翻转成 MOSS 的开机、SYSTEM DIAGNOSTICS 体检面板、HUD 四角括号输入框；吉祥物「之眼」按宇视枪球摄像机改制的实物结构程序绘制（竖版机身、侧舱三 LED、大镜头红虹膜，五态）。

## 装

```sh
miyu pkg install ./moss-bundle
# 或从社区装：miyu pkg install moss-bundle
```

装好后：新建会话选人格「MOSS」；网页设置 → 通用 → 主题选「领航员 · MOSS / 550W」，配色方案和吉祥物会一起切过去（也能单独换）。要先装好网页界面（webui）。

## 授权

代码 MIT（见 LICENSE）。字体 Rajdhani 是 OFL（见 web/fonts/OFL.txt）。「之眼」帧图为程序自绘，不含电影素材；body.js / sprite.js 是 Miyu 网页吉祥物的官方共享播放器。《流浪地球》、MOSS、550W 等名称属于其权利人，本包是粉丝致敬作品，与版权方无关联，见 NOTICE。
