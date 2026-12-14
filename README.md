# MOSS 全家桶（人格 + 主题 + 识别 + 声线）

一个包装齐四件东西：

| 部分 | 是什么 |
|---|---|
| `personas/moss/` | **MOSS 人格（极简）**：领航员号核心智能主机，英文提示词，只说明身份与任务 |
| `personas/moss-550w/` | **550W 人格（完整）**：三条硬边界、人设降级、四步思考、语言指纹、性格、禁忌、台词与正反例 |
| `web/` | **领航员主题**：深灰正交指挥台、铭牌翻转开机、体检面板、之眼吉祥物 |
| `engine/`（stt） | **MOSS 语音识别**：MOSS-Transcribe-Diarize 0.9B，本机 GPU 转写，作为 `stt.engine` |
| `engine/`（tts） | **MOSS 声线**：电影原声微调的 VITS，作为 `tts.engine`，朗读用这个声音 |

识别和朗读跑在同一个进程里，两套模型都在第一次用到时才加载。

## 装

```sh
miyu pkg install moss-bundle
```

装好后：

1. 新建会话，人格选 **MOSS**（极简）或 **550W**（完整）
2. 设置 → 通用 → 主题，选 **领航员 · MOSS / 550W**
3. 设置 → 语音输入 → 引擎，选 **MOSS 语音识别引擎**

朗读不用管：网页里用上这套主题，它会自己把「朗读 → 引擎」切到 MOSS 声线（本包自带的那条）。
每个浏览器只切一次；之后你在设置里换回别的声音，它就不再动。引擎已经是别的社区引擎时也不动。

## 模型：首页有个下载按钮

装好、在网页里切到这套主题，首页会多一块 `CORE MODELS`：

```
CORE MODELS                    INCOMPLETE
识别模型                        MISSING
声线模型                        MISSING
[ 下载缺失模型 ]
```

点一下就开始下（识别 1.9 GB、声线 152 MB，先走 hf-mirror，失败自动换 huggingface.co），
下的时候显示已经下了多少 MB，下完变成 `READY`。以后想换镜像，设环境变量 `HF_ENDPOINT` 即可。

不想点按钮的话，下面这些命令一样管用。

## 依赖（首次准备一次）

包本身不含模型和 Python 环境，按需准备：

```sh
# Python 环境（识别和朗读共用）
uv venv --python 3.12 ~/models/moss-stt-venv
VIRTUAL_ENV=~/models/moss-stt-venv uv pip install torch torchaudio \
  --index-url https://pypi.tuna.tsinghua.edu.cn/simple
VIRTUAL_ENV=~/models/moss-stt-venv UV_INDEX_URL=https://pypi.tuna.tsinghua.edu.cn/simple \
  uv pip install numpy scipy jieba pypinyin cn2an inflect unidecode eng_to_ipa

# 识别：权重（约 1.9 GB）。推理代码包里自带，不用再 clone 上游仓库
hf download OpenMOSS-Team/MOSS-Transcribe-Diarize --local-dir ~/models/MOSS-Transcribe-Diarize

# 朗读：声线权重（约 152 MB，国内用镜像）
mkdir -p ~/models/moss-vits && cd ~/models/moss-vits
for f in moss.pth config.json; do
  curl -L -o "$f" "https://hf-mirror.com/OpenMOSS/moss-vits-model/resolve/main/$f"
done
```

只想要其中一半也可以：识别不用就删 `~/models/MOSS-Transcribe-Diarize`，朗读不用就不装声线。

## 设置

| 键 | 默认 | 说明 |
|---|---|---|
| `moss-bundle.stt_model` | `~/models/MOSS-Transcribe-Diarize` | 识别权重目录 |
| `moss-bundle.tts_model` | `~/models/moss-vits` | 声线目录（moss.pth + config.json） |
| `moss-bundle.device` | `auto` | `auto` 有 CUDA 就用显卡 |

## 提示词来源

完整版人格的骨架参考了社区几份成熟提示词（yunloong-Y/AI-Skills 的 moss-550w、AndyNull/moss-skill、kondius 人设广场、Ollama 社区的 550W system prompt），措辞为本包重写，取舍思路与出处见 NOTICE。

## 实测（RTX 5070 Laptop，8 GB 显存）

| 项目 | 结果 |
|---|---|
| 识别 3 秒音频 | 0.28 秒 |
| 识别 120 秒音频 | 4.2 秒 |
| 合成 3 秒语音 | 2.4 秒（首次含加载） |
| 显存 | 识别约 2.1 GB，识别+声线合计约 2.6 GB |
| 首次加载 | 识别 0.9 秒 / 声线 0.5 秒 |

## 授权

- 人格与主题代码：MIT（见 LICENSE）
- 识别权重：Apache-2.0（OpenMOSS）
- 声线权重：**禁止商用**，模型及其衍生物的一切后果由使用者承担
- 声线推理代码改自 `open-moss/moss-tts-service`（其文本处理来自 tacotron，MIT）
- 字体 Rajdhani：SIL OFL 1.1

「MOSS」「550W」属于《流浪地球》相关权利人，本包是粉丝致敬作品，与版权方无关联，见 NOTICE。
