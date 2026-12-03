/* ============================================================
   余烬纪 · interact-data.js
   场景化热点数据
   ------------------------------------------------------------
   choice 用选项原文精确匹配 NODES[id].choices[].t；
   take 是不走剧情跳转的拾取动作，效果经 GameAPI.take 落盘。
   没有手写热点的节点由 interact.js 的通用布局接住。
   x / y 是相对 #scr-play 的百分比，dir 控制引线方向。
   ============================================================ */
(function () {
  'use strict';

  window.INTERACT_NODES = {
    q01: {
      hotspots: [
        {
          id: 'barrel', kind: 'pick', label: '拾起汽油桶', x: 24, y: 72, dir: 'up', light: true,
          take: {
            flag: 'gotBarrel',
            items: ['汽油桶 · 20L'],
            fx: { sup: 12 },
            say: '你在草窠里摸到一只沉甸甸的柴油桶，桶身上还留着半截结霜的标签。桶盖拧得很紧，至少还有二十升。'
          }
        },
        { choice: '去信号房看看那盏灯', label: '信号房', x: 44, y: 17, dir: 'up' },
        { choice: '爬上水塔，先看清整个场子', label: '水塔', x: 78, y: 28, dir: 'right' },
        { choice: '不看了，沿九号道撤出去', label: '九号道', x: 13, y: 56, dir: 'left' }
      ]
    },

    q02_signal: {
      hotspots: [
        { choice: '把纸条折好，收进口袋', label: '收起纸条', x: 33, y: 29, dir: 'right', light: true },
        { choice: '顺着铜线，找是谁点的灯', label: '顺着铜线', x: 34, y: 78, dir: 'right' }
      ]
    },

    q02b_relay: {
      hotspots: [
        { choice: '抬头，看向第七道', label: '看向第七道', x: 94, y: 58, dir: 'left' }
      ]
    },

    q02_tower: {
      hotspots: [
        { choice: '数车厢，看清车厢编号', label: '数车厢', x: 24, y: 32, dir: 'right' },
        { choice: '立刻下塔，凑近轨道', label: '下塔', x: 76, y: 70, dir: 'right' }
      ]
    },

    q02b_count: {
      hotspots: [
        { choice: '下塔，走近它', label: '走近它', x: 24, y: 34, dir: 'right' }
      ]
    },

    q02_leave: {
      hotspots: [
        { choice: '趴进草里，让它过去', label: '伏进草里', x: 18, y: 76, dir: 'right' },
        { choice: '站着不动，看清楚它', label: '站着别动', x: 82, y: 52, dir: 'left' }
      ]
    },

    q03_grass: {
      hotspots: [
        { choice: '继续趴着，等它停稳', label: '等它停稳', x: 50, y: 30, dir: 'up' }
      ]
    },

    q03_train: {
      hotspots: [
        { choice: '上车。你已经追了它五天', label: '上车', x: 50, y: 47, dir: 'down' },
        { choice: '绕到驾驶室，先看是谁在开它', label: '驾驶室', x: 20, y: 34, dir: 'left' },
        { choice: '退进草丛，等它下一次动', label: '退进草丛', x: 82, y: 74, dir: 'right' }
      ]
    },

    q04_board: {
      hotspots: [
        { choice: '抽掉离你最近的那根软管', label: '抽掉软管', x: 34, y: 65, dir: 'right' },
        { choice: '只拿走那张铜车票', label: '铜车票', x: 50, y: 32, dir: 'up' },
        { choice: '掀开帆布，看清他们的脸', label: '掀开帆布', x: 76, y: 48, dir: 'right' }
      ]
    },

    q05_pull: {
      hotspots: [
        { choice: '跳车', label: '跳车', x: 16, y: 25, dir: 'left' },
        { choice: '站着，看他走过来', label: '站着', x: 50, y: 23, dir: 'up' }
      ]
    },

    q05_ticket: {
      hotspots: [
        { choice: '把两张票都攥紧，往车门退', label: '往车门退', x: 50, y: 23, dir: 'up' },
        { choice: '举起铜票，让他看见', label: '举起铜票', x: 50, y: 50, dir: 'down' }
      ]
    },

    q05_face: {
      hotspots: [
        { choice: '回头', label: '回头', x: 50, y: 24, dir: 'up' }
      ]
    },

    q04_cab: {
      hotspots: [
        { choice: '收起记录纸带', label: '纸带', x: 50, y: 38, dir: 'up' },
        { choice: '穿上白雨衣', label: '白雨衣', x: 20, y: 62, dir: 'left' },
        { choice: '什么都不拿，去看车厢', label: '去车厢', x: 80, y: 62, dir: 'right' }
      ]
    },

    q05_record: {
      hotspots: [
        { choice: '从另一侧车门下车，钻进草丛', label: '另一个车门', x: 18, y: 58, dir: 'left' },
        { choice: '留在驾驶室，看他们要干什么', label: '留在驾驶室', x: 78, y: 42, dir: 'right' }
      ]
    },

    q05_coat: {
      hotspots: [
        { choice: '跟着他们，装作在检查', label: '跟着他们', x: 50, y: 42, dir: 'up' },
        { choice: '趁机下车', label: '趁机下车', x: 18, y: 66, dir: 'left' }
      ]
    },

    q06_face: {
      hotspots: [
        { choice: '「你叫什么。」', label: '问名字', x: 50, y: 32, dir: 'up' },
        { choice: '「他们还算活着吗。」', label: '问他们还活着吗', x: 82, y: 58, dir: 'right' },
        { choice: '下车。有些问题今晚问不完', label: '下车', x: 18, y: 68, dir: 'left' }
      ]
    },

    q06_name: {
      hotspots: [
        { choice: '「缺的那个人，是不是我？」', label: '问缺员', x: 50, y: 33, dir: 'up' },
        { choice: '转身下车', label: '转身下车', x: 82, y: 70, dir: 'right' }
      ]
    },

    q06_show: {
      hotspots: [
        { choice: '接过纸条', label: '接过纸条', x: 50, y: 50, dir: 'down' }
      ]
    },

    k01: {
      hotspots: [
        { choice: '去锈秤交易所，交欠下的路税', label: '锈秤交易所', x: 22, y: 62, dir: 'left' },
        { choice: '先看悬赏板', label: '悬赏板', x: 80, y: 60, dir: 'right' },
        { choice: '去找角落里那个举牌子的老太太', label: '老太太', x: 50, y: 30, dir: 'up' }
      ]
    },

    k02_tax: {
      hotspots: [
        { choice: '把身上的物资全推过去', label: '过秤', x: 50, y: 62, dir: 'down' },
        { choice: '「我先考虑一下。」', label: '先考虑', x: 22, y: 40, dir: 'left' },
        { choice: '「签字是签给谁？」', label: '问签字', x: 80, y: 40, dir: 'right' }
      ]
    },

    k03_old: {
      hotspots: [
        { choice: '「他……五天前死了。」', label: '告诉他', x: 34, y: 46, dir: 'left' },
        { choice: '「我认识他。他还活着。」', label: '说他活着', x: 76, y: 54, dir: 'right' },
        { choice: '蹲下来，问她信上写了什么', label: '问信', x: 50, y: 76, dir: 'down' }
      ]
    },

    k04_kelan: {
      hotspots: [
        { choice: '签字接班', label: '签字', x: 50, y: 62, dir: 'down' },
        { choice: '写报告：我要真相被记录', label: '写报告', x: 22, y: 42, dir: 'left' },
        { choice: '「我要先弄明白这列车是什么。」', label: '先问清楚', x: 80, y: 42, dir: 'right' }
      ]
    },

    y01: {
      hotspots: [
        { choice: '走过去', label: '走过去', x: 50, y: 32, dir: 'up' },
        { choice: '先看看别的摊位', label: '看摊位', x: 80, y: 58, dir: 'right' }
      ]
    },

    s01: {
      hotspots: [
        { choice: '贴着另一侧墙往里走', label: '贴墙往里', x: 78, y: 44, dir: 'right' },
        { choice: '先用手电扫一遍墙上的茧', label: '扫墙上的茧', x: 24, y: 44, dir: 'left', light: true }
      ]
    },

    s02_scan: {
      hotspots: [
        { choice: '顺着他指的方向走', label: '顺着手指', x: 50, y: 38, dir: 'up' },
        { choice: '关掉手电，摸黑过去', label: '关手电', x: 78, y: 62, dir: 'right' }
      ]
    },

    s02_walk: {
      hotspots: [
        { choice: '捡起枪，继续走', label: '捡枪', x: 50, y: 72, dir: 'down', light: true },
        { choice: '越过它，不停', label: '越过它', x: 80, y: 42, dir: 'right' }
      ]
    }
  };

  /* 通用布局：按选项顺序把热点钉在画面四周，绝不压住中间的正文。 */
  window.INTERACT_SLOTS = [
    { x: 17, y: 32, dir: 'right' },
    { x: 83, y: 32, dir: 'left' },
    { x: 17, y: 72, dir: 'right' },
    { x: 83, y: 72, dir: 'left' },
    { x: 50, y: 84, dir: 'up' },
    { x: 50, y: 18, dir: 'down' }
  ];
})();
