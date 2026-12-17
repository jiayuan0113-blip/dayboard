import type { Icon } from '@phosphor-icons/react'
import {
  ForkKnifeIcon, CoffeeIcon, BarbellIcon, PersonSimpleRunIcon, PersonSimpleWalkIcon, BookOpenIcon, ChalkboardTeacherIcon,
  PenNibIcon, VideoCameraIcon, CameraIcon, UsersThreeIcon, UsersIcon, ChatsCircleIcon, PhoneIcon, EnvelopeSimpleIcon,
  PaperPlaneTiltIcon, BriefcaseIcon, ChartBarIcon, ChartLineUpIcon, TerminalWindowIcon, LightbulbIcon, CompassIcon,
  HouseIcon, ShoppingCartIcon, BroomIcon, TShirtIcon, MoonIcon, MusicNotesIcon, GiftIcon, ConfettiIcon, CakeIcon,
  ScrollIcon, UploadSimpleIcon, DownloadSimpleIcon, StethoscopeIcon, ToothIcon, ReceiptIcon, WalletIcon,
  PresentationChartIcon, MicrophoneIcon, NewspaperIcon, RocketLaunchIcon, PuzzlePieceIcon, CubeIcon, SparkleIcon,
  PlantIcon, SunIcon, FlagIcon, TargetIcon, AirplaneTiltIcon, CarIcon, RobotIcon, PlugsConnectedIcon, PaletteIcon,
  PaintBrushIcon, ClipboardTextIcon, IdentificationCardIcon, HandshakeIcon, SpadeIcon, FlowerLotusIcon,
  SwimmingPoolIcon, PawPrintIcon, PackageIcon, FilmSlateIcon, StarIcon, LeafIcon, LightningIcon, PlanetIcon,
  FeatherIcon, MountainsIcon, AnchorIcon, NotebookIcon, ScissorsIcon, MagnifyingGlassIcon, TranslateIcon, PillIcon,
  BicycleIcon, TreeEvergreenIcon, ShapesIcon, ButterflyIcon, BirdIcon, CactusIcon,
} from '@phosphor-icons/react'

/*
 * 日视图胶囊里的小图标（2026-12-17 她说「那个胶囊里能不能随机分配一些 icon」）。
 * 先按标题里的字挑一个对得上的（吃饭→刀叉、开会→几个人），标题看不出来就看清单名；
 * 都对不上才「随机」，但按任务 id 固定下来，同一件事每次打开都是同一个，不会一刷新就换。
 * 规则从具体到笼统排，第一条对上的算数。
 */
const RULES: [RegExp, Icon][] = [
  // 中文按字匹配；英文按整词（\b），免得「rerun」「scrub」这类词被拆开误中
  [/生日|蛋糕|\bbirthday\b|\bcake\b/i, CakeIcon],
  [/团建|party|派对|聚会|圣诞|跨年|庆祝|节日|\boffsite\b|celebrat/i, ConfettiIcon],
  [/礼物|送礼|\bgifts?\b/i, GiftIcon],
  [/掼蛋|打牌|扑克|桌游|麻将|狼人杀|\bpoker\b|board games?/i, SpadeIcon],
  [/饭|餐|吃|火锅|烧烤|外卖|做菜|下厨|\b(lunch|dinner|breakfast|brunch|meals?|cook|cooking|recipe|pasta)\b/i, ForkKnifeIcon],
  [/咖啡|奶茶|下午茶|\bcoffee\b|\btea\b/i, CoffeeIcon],
  [/跑步|晨跑|夜跑|慢跑|\b(run|running|jog|jogging)\b/i, PersonSimpleRunIcon],
  [/散步|遛弯|走路|徒步|\b(walk|hike|hiking)\b/i, PersonSimpleWalkIcon],
  [/健身|撸铁|力量|普拉提|运动|锻炼|\b(gym|workout|pilates)\b/i, BarbellIcon],
  [/瑜伽|冥想|拉伸|\b(yoga|meditat\w*|stretch\w*)\b/i, FlowerLotusIcon],
  [/游泳|\bswim\w*/i, SwimmingPoolIcon],
  [/骑车|骑行|单车|\b(bike|cycling)\b/i, BicycleIcon],
  [/爬山|登山|\bclimb\w*/i, MountainsIcon],
  [/睡|午休|早睡|\b(sleep|nap)\b/i, MoonIcon],
  [/医院|看病|体检|复查|挂号|\b(doctor|clinic|checkup|hospital)\b/i, StethoscopeIcon],
  [/牙|\bdentist\b/i, ToothIcon],
  [/吃药|药|\b(meds|medicine|pharmacy)\b/i, PillIcon],
  [/理发店|剪头|剪发|美甲|\bhaircut\b/i, ScissorsIcon],   // 不写单个「理发」，免得「整理发票」变剪刀
  [/遛狗|猫|狗|宠物|\b(dog|cat|vet)\b/i, PawPrintIcon],
  [/浇花|养花|插花|植物|绿植|\b(plants?|garden\w*)\b/i, PlantIcon],
  [/机票|航班|出差|旅行|旅游|酒店|\b(flight|trip|travel|hotel)\b/i, AirplaneTiltIcon],   // 不写「飞」，免得「飞书」变飞机
  [/打车|开车|洗车|加油|停车|\b(car|drive)\b/i, CarIcon],
  [/驾驶证|驾照|身份证|护照|签证|证件|户口|社保|\b(passport|visa|license)\b/i, IdentificationCardIcon],
  [/快递|取件|寄|包裹|\b(parcel|package|delivery)\b/i, PackageIcon],
  [/照片|相册|\bphotos?\b/i, CameraIcon],
  [/买|购物|超市|采购|下单|\b(buy|groceries|grocery|shopping|market)\b/i, ShoppingCartIcon],
  [/打扫|收拾|整理房|大扫除|家务|桌面|\b(clean|cleaning|tidy|chores)\b/i, BroomIcon],
  [/洗衣|衣服|衣橱|穿搭|\b(laundry|clothes)\b/i, TShirtIcon],
  [/发票|报销|收据|\b(receipts?|invoices?|expenses?)\b/i, ReceiptIcon],
  [/投资|理财|基金|股票|定投|\b(invest\w*|stocks?)\b/i, ChartLineUpIcon],
  [/记账|付款|缴费|转账|账单|房租|工资|\b(bills?|pay|rent|budget)\b/i, WalletIcon],
  [/电话|打给|视频通话|\b(call|phone)\b/i, PhoneIcon],
  [/邮件|email|mail|回信|\binbox\b/i, EnvelopeSimpleIcon],
  [/newsletter|周刊|简报/i, NewspaperIcon],
  [/播客|录音|podcast/i, MicrophoneIcon],
  [/拍|视频|剪辑|vlog|直播|b站|\b(video|film|filming)\b/i, VideoCameraIcon],
  [/电影|追剧|纪录片|\b(movie|cinema)\b/i, FilmSlateIcon],
  [/音乐|练琴|唱歌|吉他|钢琴|\b(music|piano|guitar)\b/i, MusicNotesIcon],
  [/画|插画|手绘|\b(draw|drawing|paint|sketch)\b/i, PaintBrushIcon],
  [/xhs|小红书|公众号|推文|帖子|博客|笔记/i, CameraIcon],
  [/翻译|英语|日语|口语|单词|\b(translat\w*|vocab\w*)\b/i, TranslateIcon],
  [/专利|交底书|合同|协议|法务|\b(patent|contract)\b/i, ScrollIcon],
  [/投递|申请|提交|报名|\b(apply|submit)\b/i, PaperPlaneTiltIcon],
  [/面试|面经|\binterviews?\b/i, ChatsCircleIcon],
  [/简历|\b(resume|cv)\b/i, ClipboardTextIcon],
  [/客户|合作|商务|谈判|\b(customers?|clients?|partners?|vendors?)\b/i, HandshakeIcon],
  [/开会|会议|周会|例会|晨会|1on1|对齐|同步|讨论|\b(meeting|standup|sprint|retro|sync)\b|\b1:1\b/i, UsersThreeIcon],
  [/汇报|演示|分享会|讲|ppt|presentation|deck|\b(slides|demo|talk)\b/i, PresentationChartIcon],
  [/上课|课程|讲座|培训|课|\b(class|course|lecture|workshop)\b/i, ChalkboardTeacherIcon],
  [/模型|\bai\b|llm|gpt|claude|agent/i, RobotIcon],
  [/mcp|接入|对接|集成|api|插件|\bintegrat\w*/i, PlugsConnectedIcon],
  [/跳板机|服务器|部署|安装|终端|代码|编程|开发|bug|脚本|\b(sql|code|coding|deploy|debug|server|script|website)\b/i, TerminalWindowIcon],
  [/上传|\bupload\b/i, UploadSimpleIcon],
  [/下载|\bdownload\b/i, DownloadSimpleIcon],
  [/\bui\b|\bux\b|界面|设计|原型|figma|视觉|\b(design|prototype|mockups?|wireframes?)\b/i, PaletteIcon],
  [/数据|分析|报表|指标|统计|看板|dashboard|\b(data|analytics|metrics|survey|results)\b/i, ChartBarIcon],
  [/调研|研究|搜|查|\b(research|investigate)\b/i, MagnifyingGlassIcon],
  [/周报|日报|月报|报告|总结|复盘|反思|日记|\b(report|journal|review)\b/i, NotebookIcon],
  [/方向|规划|计划|目标|路线|职业|\b(roadmap|okrs?|plan|planning|goals?|strategy)\b/i, CompassIcon],
  [/写|文案|稿|文章|句|一篇|\b(write|writing|post|blog|essay|notes)\b/i, PenNibIcon],
  [/读|看书|书|资料|文档|学习|阅读|\b(read|reading|book|learn|learning|study|pages)\b/i, BookOpenIcon],
  [/思考|想想|想法|灵感|点子|头脑风暴|\b(think|ideas?|brainstorm)\b/i, LightbulbIcon],
  [/优化|改进|迭代|重构|\b(improve|refactor|polish)\b/i, SparkleIcon],
  [/上线|发布|launch|\b(ship|release)\b/i, RocketLaunchIcon],
  [/需求|产品|prd|功能|流程|\b(feature|product|spec)\b/i, CubeIcon],
  // 清单名常见的大类，放最后兜一下
  [/自媒体|内容|\bcontent\b/i, CameraIcon],
  [/人际|朋友|家人|社交|妈|爸|\b(friends?|family|mom|dad)\b/i, UsersIcon],
  [/工作|公司|上班|\b(work|office)\b/i, BriefcaseIcon],
  [/生活|居家|回家|家里|\b(life|home|personal)\b/i, HouseIcon],   // 不写单个「家」，免得「专家」「大家」变房子
  [/健康|\bhealth\b/i, LeafIcon],
  [/\bside project\b/i, RocketLaunchIcon],
]

/** 都对不上时从这里挑：形状中性、不带情绪的图标（不用心形、警告三角这类） */
const SPARE: Icon[] = [
  StarIcon, SparkleIcon, FlagIcon, TargetIcon, LeafIcon, LightningIcon, PlanetIcon, FeatherIcon, AnchorIcon,
  PuzzlePieceIcon, ShapesIcon, SunIcon, TreeEvergreenIcon, ButterflyIcon, BirdIcon, CactusIcon, RocketLaunchIcon, CubeIcon,
]

const hash = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h) }

export function iconFor(id: string, title: string, listName?: string): Icon {
  for (const text of [title, listName ?? '']) {
    if (!text) continue
    for (const [re, icon] of RULES) if (re.test(text)) return icon
  }
  return SPARE[hash(id) % SPARE.length]
}
