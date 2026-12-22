// 《偏旁密码 · 形声字工坊》文案常量表
// 来源：Doubao 对话 2026-12-02（难度递进闯关定稿版），一字不改照录。
// 全部页面文案集中在此文件，禁止硬编码散落在组件内。
const TEXT = {
P0: {
PAGE_TITLE: "偏旁密码・形声字工坊",
WELCOME_TITLE: "欢迎来到形声字的秘密世界！",
WELCOME_LINE1: "形声字就像密码组合：",
WELCOME_LINE2: "形旁告诉你这个字和什么有关，",
WELCOME_LINE3: "声旁提示这个字大概怎么读。",
WELCOME_LINE4: "新华字典部首大约 189 个，今天我们一起解锁偏旁密码！",
BTN_START: "开始游戏",
BTN_CONTINUE: "继续上次进度",
BTN_HELP: "说明",
HELP_MODAL_TITLE: "游戏说明",
HELP_MODAL_BODY: "本游戏分为三个递进阶段，关卡难度循序渐进：① 偏旁档案馆：每个家族分简单、普通、困难三关，逐级闯关，认识偏旁，答题解锁；② 声旁转盘：转动外圈偏旁，和内圈声旁拼出新字，选出形旁的含义，同样三关递进；③ 造字工坊：60 秒限时拖拽造字，完成 10 道挑战题。✅ 答错的题目自动存入错题本，可以反复重练；✅ 阶段一单个家族三关全部通关，获得一张规律总结卡；✅ 已解锁偏旁可在偏旁图鉴回顾收集；✅ 阶段二声旁转盘 5 个家族困难关全部三星，解锁「造字小能手」徽章；✅ 阶段一 5 家族简单关全部过关解锁阶段二；阶段二 5 家族普通关全部过关解锁阶段三造字工坊",
BTN_HELP_CONFIRM: "知道了"
},
P1: {
PAGE_TITLE: "偏旁密码・形声字工坊",
TOP_INFO_TOTAL: "总分：",
TOP_INFO_STREAK: "连续答对：",
TOP_INFO_BADGE_LOCK: "徽章：未解锁",
TOP_INFO_BADGE_GET: "徽章：造字小能手",
CARD_STAGE1_TITLE: "阶段一 偏旁档案馆",
CARD_STAGE2_TITLE: "阶段二 声旁转盘",
CARD_STAGE3_TITLE: "阶段三 造字工坊",
NAV_GALLERY: "📖 偏旁图鉴",
NAV_WRONGBOOK: "❌ 错题本",
NAV_RULECARD: "🗂 规律总结卡"
},
P2: {
PAGE_TITLE: "阶段一・偏旁档案馆",
SUBTITLE: "认识偏旁，读懂形旁的含义，答题解锁偏旁",
DESC: "这里收藏偏旁精灵！学习偏旁含义，答对题目即可解锁，解锁后可在偏旁图鉴查看。本阶段按声旁家族依次推进，包家族→青家族→尧家族→巴家族→马家族；每个家族分简单、普通、困难三关，逐级闯关；包家族第一关只解锁氵、扌、足、火、衤这5个偏旁；刨使用刂立刀旁，本关不开放，刨放到马家族关卡学习。",
UNLOCK_COUNT: "已解锁偏旁数量：X / 14",
BTN_BACK_HOME: "返回首页"
},
P3: {
PAGE_TITLE_TEMPLATE: "{family} 家族・形声字学习",
LEVEL_EASY_NAME: "第一关・简单",
LEVEL_NORMAL_NAME: "第二关・普通",
LEVEL_HARD_NAME: "第三关・困难",
LEVEL_EASY_DESC: "有拼音 + 字义提示，不限时，3 个选项",
LEVEL_NORMAL_DESC: "只有拼音，倒计时 30 秒，3 个选项",
LEVEL_HARD_DESC: "无提示，倒计时 20 秒，4 个选项 + 干扰偏旁",
BAO_NOTICE_MODAL_TITLE: "本关解锁说明",
BAO_NOTICE_MODAL_BODY: "包家族第一关，本次只解锁偏旁：氵、扌、足、火、衤。刨（páo）是刂立刀旁，立刀旁不在本关解锁，刨会放到马家族关卡学习。本关答题字：泡 pào、抱 bào、跑 pǎo、炮 pào、袍 páo。刨另有读音 bào，本游戏只教 páo。",
BTN_NOTICE_CONFIRM: "我知道了",
BTN_BACK_FAMILY_OVERVIEW: "返回家族总览",
MA_FAMILY_NOTICE_MODAL_TITLE: "本关解锁说明",
MA_FAMILY_NOTICE_MODAL_BODY: "马家族关卡解锁刂立刀旁，学习刨 páo，形旁刂立刀旁，和刀有关，例词刨子。刨另有读音 bào，本游戏只教 páo。骂 mà 形旁是两个口，单偏旁转盘无法对位，骂只在造字工坊出现。"
},
P4: {
TOP_FAMILY: "家族：",
TOP_QUESTION_NO: "第 X / 5 题",
TOP_SCORE: "当前得分：",
TOP_STREAK: "连续答对：",
QUESTION_TITLE: "请问：这个字的形旁是什么含义？",
CORRECT_MODAL_TITLE: "答对啦！",
CORRECT_FIRST_BODY: "+10 分！形旁表示 {meaning}，声旁 {family} 提示读音！",
CORRECT_SECOND_BODY: "+5 分！继续巩固形声字规律！",
STREAK_3_TOAST: "🎉 连续答对 3 题！额外 + 30 分！",
WRONG_MODAL_TITLE: "答错啦",
WRONG_BODY: "正确答案是：{radical}（{meaning}）",
BTN_RETRY: "重试本题",
BTN_SKIP: "跳过本题",
TIMEOUT_MODAL_TITLE: "时间到！",
TIMEOUT_BODY: "本题未作答，记入错题本",
BTN_NEXT_QUESTION: "下一题"
},
P5: {
PAGE_TITLE_TEMPLATE: "{family} 家族 {levelName} 结算",
ANSWER_COUNT: "答对题数：X / 5",
STAR_LABEL: "星级：",
FAIL_TITLE: "很遗憾，答对不足 3 题，本关未过关！",
BTN_RETRY_LEVEL: "重新挑战本关",
BTN_BACK_FAMILY: "返回家族学习页",
PASS_TITLE: "🎉 本关通关！",
PASS_STAR_TITLE: "恭喜！本关拿到三星！",
SCORE_LIST_LABEL: "得分明细",
SCORE_LINE1: "基础答对得分：X 分",
SCORE_LINE2: "第二次答对补分：X 分",
SCORE_LINE3: "过关奖励：+50 分",
SCORE_LINE4: "三星奖励：+20 分",
SCORE_LINE5: "连对 3 题奖励：+30 分",
SCORE_LINE6: "总分：X 分",
RULE_CARD_MODAL_TITLE: "获得规律总结卡",
RULE_CARD_TEXT: "✨ 形声字规律卡 ✨\n形旁告诉我们意思，声旁提示我们读音",
BTN_TAKE_CARD: "收下卡片",
BTN_NEXT_LEVEL: "下一关",
BTN_REPLAY_LEVEL: "重玩本关",
BTN_BACK_FAMILY_LEARN: "返回家族学习页"
},
P6: {
PAGE_TITLE: "阶段二・声旁转盘",
SUBTITLE: "内圈固定声旁，外圈旋转偏旁，拼出新字，选出形旁含义得分",
DESC: "内圈是声旁家族，外圈是偏旁！转动外圈，让偏旁和内圈声旁组合成形声字，然后选出这个形旁的含义！每个家族分简单、普通、困难三关逐级闯关；马家族转盘不收录骂（骂需要双口形旁，只在造字工坊出现），也不收录刨（刨的声旁是包，在阶段一马家族和造字工坊学）。",
COMPLETE_COUNT: "已完成家族数量 X /5",
BTN_BACK_HOME: "返回首页"
},
P7: {
TOP_FAMILY: "家族：",
TOP_QUESTION_NO: "第 X / 5 题",
TOP_SCORE: "得分",
TOP_STREAK: "连续答对",
WHEEL_HINT: "👉 滑动外圈转盘，对准声旁，拼出新字！",
TOAST_SPIN_SUCCESS: "✅ 成功拼出形声字！",
TOAST_SPIN_FAIL: "❌ 这个组合不是本家族形声字，请继续转动转盘！"
},
P8: {
PAGE_TITLE: "阶段三・造字工坊",
SUBTITLE: "拖拽形旁 + 声旁，完成造字挑战！",
DESC: "限时挑战！总时长 60 秒，一共 10 道造字题！拖拽形旁偏旁，搭配声旁，拼出正确形声字，作答形旁含义得分！骂需要拖拽两次口组成双口，搭配声旁马拼出骂。",
BTN_START_CHALLENGE: "开始挑战",
BTN_BACK_HOME: "返回首页"
},
P9: {
TOP_TIMER: "倒计时：60s",
TOP_QUESTION_NO: "第 X /10 题",
TOP_SCORE: "当前得分",
TOP_STREAK: "连续答对",
QUESTION_HINT: "请拖拽形旁 + 声旁，拼出，并选择形旁含义",
TOAST_DRAG_WRONG: "❌ 拼字不正确，请重新拖拽！"
},
P10: {
PAGE_TITLE: "造字工坊 挑战完成",
ANSWER_COUNT: "答对 X / 10",
FINISH_TEXT: "🎉 造字挑战完成！你已经掌握形声字密码！",
BTN_RETRY_CHALLENGE: "再来一次",
BTN_BACK_HOME: "返回首页"
},
PA: {
PAGE_TITLE: "偏旁图鉴（偏旁精灵收集册）",
DESC: "像收集精灵一样，查看所有已经解锁的偏旁！未解锁：灰色问号；已解锁卡片：偏旁符号 + 名称 + 释义",
BTN_BACK_HOME: "返回首页"
},
PB: {
PAGE_TITLE: "错题本",
DESC: "所有答错、超时未答的形声字组合会自动保存在这里，可以反复再挑战！",
BTN_RETRY_ITEM: "重新挑战",
BTN_CLEAR_ALL: "清空错题本",
CLEAR_CONFIRM_TITLE: "确认清空全部错题记录？",
BTN_CONFIRM: "确认",
BTN_CANCEL: "取消",
BTN_BACK_HOME: "返回首页"
},
PC: {
PAGE_TITLE: "形声字规律卡收藏册",
DESC: "阶段一单个家族三关全部通关，获得一张规律总结卡",
RULE_CARD_TEXT: "✨ 形声字规律卡 ✨\n形旁告诉我们意思，声旁提示我们读音",
BTN_BACK_HOME: "返回首页"
},
GLOBAL: {
SAVE_ERROR_TITLE: "存档异常",
SAVE_ERROR_BODY: "本地存档读取失败，是否重置全部进度？",
BTN_RESET: "重置进度",
BTN_CANCEL: "取消",
LOCK_LEVEL_TITLE: "关卡未解锁",
LOCK_LEVEL_BODY: "请先完成上一关 / 上一家族，才能解锁本关卡！",
BTN_KNOW: "知道了",
BADGE_MODAL_TITLE: "🏅 恭喜！",
BADGE_MODAL_BODY: "阶段二声旁转盘 5 个家族困难关全部三星！解锁徽章！",
BTN_GOTO_STAGE3: "前往阶段三 造字工坊",
DIFF_BADGE_EASY: "简单",
DIFF_BADGE_NORMAL: "普通",
DIFF_BADGE_HARD: "困难",
BTN_INTRO_SHOW: "玩法详情 ▸",
BTN_INTRO_HIDE: "收起 ▾"
},
// V1 (2026-12-15): homepage restructure, character-card collection and the
// share image. New copy for the new surfaces only; the Doubao text above is
// unchanged.
V1: {
HOME_GUIDE: "汉字是密码：偏旁管意思，声旁管读音。",
HOME_BTN_START: "开始闯关",
HOME_BTN_START_SUB: "偏旁密码 · 形声字工坊",
HOME_BTN_RACE: "拼字竞速",
HOME_BTN_RACE_SUB: "30 秒拼出 5 个汉字",
HOME_BTN_CARDS: "我的字卡集",
HOME_BTN_CARDS_SUB: "答对汉字，收集字卡",
HOME_CARDS_PROGRESS: "已收集 X / Y",
BTN_HOW_TO_PLAY: "怎么玩",
BTN_HOW_TO_PLAY_HIDE: "收起说明",
BTN_MORE: "更多功能",
BTN_MORE_HIDE: "收起菜单",
MENU_LEARN: "字卡学习",
MENU_QUIZ: "小测验",
MENU_ASSISTANT: "AI 助教",
HELP_TITLE: "怎么玩",
HELP_BODY: "《偏旁密码 · 形声字工坊》分三关递进：① 偏旁档案馆——认识偏旁，答题解锁；② 声旁转盘——转动偏旁，和声旁拼出新字；③ 造字工坊——60 秒限时造字。每答对一个汉字，就能把它的字卡收入「我的字卡集」。拼字竞速是 30 秒拼 5 个字的计时游戏。免费，无需注册，进度存在这个浏览器里。",
CARD_NEW_BADGE: "新字卡",
CARD_OWNED_BADGE: "已收集",
CARD_COLLECTED_LINE: "字卡已收入字卡集（X / Y）",
CARD_RADICAL_LINE: "形旁{radical}：{meaning}",
CARD_EXAMPLE_LINE: "组词：{example}",
CARD_FAMILY_LINE: "「{phonetic}」声家族：{chars} 都和「{phonetic}」读音有关",
NAV_CARDS: "字卡集",
COLLECTION_TITLE: "我的字卡集",
COLLECTION_DESC: "每答对一个汉字，就能收集它的字卡。集齐全部字卡，成为造字小能手！",
COLLECTION_PROGRESS: "已收集 X / Y 张字卡",
COLLECTION_EMPTY: "还没有字卡。去闯关答对汉字，第一张字卡就是你的！",
COLLECTION_LOCKED: "？",
BADGE_EARNED: "造字小能手徽章",
BADGE_LOCKED: "徽章未解锁",
STREAK_LABEL: "连击",
BTN_SHARE_IMAGE: "生成分享图",
SHARE_TITLE: "偏旁密码 · 形声字工坊",
SHARE_UNLOCKED: "本次解锁",
SHARE_UNLOCKED_NONE: "本次没有新字卡，继续闯关收集吧",
SHARE_STREAK: "最高连击",
SHARE_COLLECTION: "字卡收集",
SHARE_SCORE: "本关得分",
SHARE_STARS: "星级",
SHARE_SAVE_HINT: "长按图片可以保存，发给老师和家长",
SHARE_DOWNLOAD: "下载图片",
SHARE_CLOSE: "关闭",
SHARE_FAILED: "这个浏览器生成不了图片，可以直接截图分享。",
CHALLENGE_CARD_TOAST: "新字卡收入字卡集！",
// Sound (2026-12-15, Sally approved): feedback tones + tap-to-listen
// reading + one global toggle. No background music until after submission.
SOUND_ON: "🔊 声音：开",
SOUND_OFF: "🔇 声音：关",
BTN_LISTEN: "🔊 听一听",
LISTEN_LABEL: "听这个字的读音"
}
};

export default TEXT;
