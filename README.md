# MOSS 全家桶（人格 + 主题 + 声线）

一个包装齐四件东西：

| 部分 | 是什么 |
|---|---|
| `personas/moss/` | **MOSS 人格（极简）**：领航员号核心智能主机，英文提示词，只说明身份与任务 |
| `personas/moss-550w/` | **550W 人格（完整）**：三条硬边界、人设降级、四步思考、语言指纹、性格、禁忌、台词与正反例 |
| `web/` | **领航员主题**：深灰正交指挥台、铭牌翻转开机、体检面板、之眼吉祥物 |
| `engine/` | **MOSS 声线**：电影原声微调的 VITS，作为 `tts.engine`，朗读用这个声音 |

语音识别不归这个包：Miyu 自带的引擎（SenseVoice）就在本机跑，够用，也不用多下 1.9 GB 的模型。

声线在第一次朗读时才加载，平时进程只占几十 MB。

## 装

```sh
miyu pkg install moss-bundle
```

装好后：

1. 新建会话，人格选 **MOSS**（极简）或 **550W**（完整）
2. 设置 → 通用 → 主题，选 **领航员 · MOSS / 550W**


朗读不用管：网页里用上这套主题，它会自己把「朗读 → 引擎」切到 MOSS 声线（本包自带的那条）。
每个浏览器只切一次；之后你在设置里换回别的声音，它就不再动。引擎已经是别的社区引擎时也不动。

## 模型：首页有个下载按钮

装好以后，**首页**有一块 `CORE MODELS`（用这套主题时才露）；**设置 → 软件后台 → MOSS 全家桶**里还有一页，不挑主题：

```
CORE MODELS                    INCOMPLETE
声线模型                        MISSING
[ 下载缺失模型 ]
```

点一下就开始下（152 MB，先走 hf-mirror，失败自动换 huggingface.co），
下的时候显示已经下了多少 MB，下完变成 `READY`。以后想换镜像，设环境变量 `HF_ENDPOINT` 即可。

不想点按钮的话，下面这些命令一样管用。

## 依赖（首次准备一次）

包本身不含模型和 Python 环境，按需准备：

```sh
# Python 环境（朗读用）
uv venv --python 3.12 ~/models/moss-stt-venv
VIRTUAL_ENV=~/models/moss-stt-venv uv pip install torch torchaudio \
  --index-url https://pypi.tuna.tsinghua.edu.cn/simple
VIRTUAL_ENV=~/models/moss-stt-venv UV_INDEX_URL=https://pypi.tuna.tsinghua.edu.cn/simple \
  uv pip install numpy scipy jieba pypinyin cn2an inflect unidecode eng_to_ipa

# 朗读：声线权重（约 152 MB，国内用镜像）
mkdir -p ~/models/moss-vits && cd ~/models/moss-vits
for f in moss.pth config.json; do
  curl -L -o "$f" "https://hf-mirror.com/OpenMOSS/moss-vits-model/resolve/main/$f"
done
```

只用网页主题、不要声音也可以：不准备 Python 环境和声线，其他两样照样工作。

## 设置

| 键 | 默认 | 说明 |
|---|---|---|
| `moss-bundle.tts_model` | `~/.miyu/var/lib/moss-bundle/moss-vits` | 声线目录（moss.pth + config.json），在后台页里改 |
| `moss-bundle.device` | `auto` | `auto`/`cuda`/`hip`/`mps`/`cpu`，在后台页里改 |

这两项在清单里标了 `hidden`：设置页不再单列，改都在后台页里改（那里有模型目录和推理设备两行）。

模型默认放在包的**状态目录**（`var/lib/moss-bundle/`）里，所以**卸载这个包时模型会一起删掉**，不留 152 MB 的垃圾。想留着就自己把目录改到别处。后台页上也有一个「卸载模型」按钮，只删模型、不动包。

## 提示词来源

完整版人格的骨架参考了社区几份成熟提示词（yunloong-Y/AI-Skills 的 moss-550w、AndyNull/moss-skill、kondius 人设广场、Ollama 社区的 550W system prompt），措辞为本包重写，取舍思路与出处见 NOTICE。

## 设备：AMD / 苹果芯片

`auto` 会挑可用的后端：NVIDIA 的 CUDA、AMD 的 ROCm（HIP，和 CUDA 同一套接口）、
苹果芯片的 MPS，没有就回落 CPU。AMD 机器在设置里把「推理设备」选成 `hip`
（或直接 `auto`），前提是装的是 ROCm 版 torch：

```sh
# ROCm 版 torch（按你的系统装 ROCm，不能拿 CUDA 版凑）
uv pip install torch --index-url https://download.pytorch.org/whl/rocm6.3
```

其它依赖和上面一样。CPU 后端随时可用，实测 2.9 秒合成 3.0 秒语音。

## 实测（RTX 5070 Laptop，8 GB 显存）

| 项目 | 结果 |
|---|---|
| 合成 3.4 秒语音 | 1.3 秒（首次含加载） |
| 显存 | 约 0.6 GB |
| 首次加载 | 0.5 秒 |

## 授权

- 人格与主题代码：MIT（见 LICENSE）
- 声线权重：**禁止商用**，模型及其衍生物的一切后果由使用者承担
- 声线推理代码改自 `open-moss/moss-tts-service`（其文本处理来自 tacotron，MIT）
- 字体 Rajdhani：SIL OFL 1.1

「MOSS」「550W」属于《流浪地球》相关权利人，本包是粉丝致敬作品，与版权方无关联，见 NOTICE。

## 登录页

Miyu 网页界面 2026.12.7 起（miyu-web#107）皮肤包可以自带登录页样式：本包在 `skin.packs` 里挂了 `web/signin.css`（还有一张电影里的 550W 特写 `web/moss-550w.webp`）。
在网页里选过这套主题之后，退出登录再打开，登录几屏就是 MOSS 的样子——深空底、工程网格、550W 特写横幅、标题「登录 550W」、描边的登录按钮。

- 只对「这个浏览器用过这套主题」生效：新设备第一次登录还是默认样子，登录并选一次主题后下次才是；
- 样式约 14 KiB，规则都写在 `:root[data-skin="moss"]` 下面，相对地址由网页界面换成绝对地址；
- 特写图来自公开转载的《流浪地球2》550W 剧照裁切（避开了片名水印），仅供个人欣赏，不要商用。
