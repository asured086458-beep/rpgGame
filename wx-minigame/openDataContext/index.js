/**
 * Friend ranking of the daily match. This runs in WeChat's open data context, the only place that
 * may read friends' names and scores. It paints them on the shared canvas, which the game then
 * shows; nothing is sent back to the game. See src/core/social.ts for the other side.
 */
var ROW = 46;
var INK = '#35291E';
var SOFT = '#6B5A48';
var LINE = 'rgba(53, 41, 30, 0.16)';
var MEDALS = ['#D9A02B', '#9AA3AA', '#B9783F'];

var canvas = wx.getSharedCanvas();
var g = canvas.getContext('2d');
var avatars = {};
/** Every request gets a number, so late answers and pictures of an old one paint nothing. */
var current = 0;

function write(text, x, y, size, color, align, weight, maxW) {
  g.font = (weight || 'normal') + ' ' + size + 'px sans-serif';
  g.fillStyle = color;
  g.textAlign = align || 'left';
  g.textBaseline = 'middle';
  var shown = String(text);
  if (maxW && g.measureText(shown).width > maxW) {
    while (shown.length > 1 && g.measureText(shown + '…').width > maxW) shown = shown.slice(0, -1);
    shown += '…';
  }
  g.fillText(shown, x, y);
}

function clear() {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, canvas.width, canvas.height);
}

function showNote(lines, scale) {
  clear();
  g.setTransform(scale, 0, 0, scale, 0, 0);
  var w = canvas.width / scale;
  var y = (canvas.height / scale) * 0.4;
  for (var i = 0; i < lines.length; i++) write(lines[i], w / 2, y + i * 22, 14, SOFT, 'center', 'bold', w - 24);
}

/** Score a friend reached on that day, or null when the stored one is of another day. */
function readScore(friend, key, day) {
  var list = friend.KVDataList || friend.data || [];
  for (var i = 0; i < list.length; i++) {
    if (list[i].key !== key) continue;
    try {
      var value = JSON.parse(list[i].value);
      if (value.day === day && value.wxgame && isFinite(value.wxgame.score)) return Number(value.wxgame.score);
    } catch (e) {
      return null;
    }
  }
  return null;
}

function drawAvatar(url, x, y, size, repaint) {
  g.fillStyle = LINE;
  g.fillRect(x, y, size, size);
  if (!url) return;
  var known = avatars[url];
  if (known) {
    if (known.ready) g.drawImage(known.image, x, y, size, size);
    return;
  }
  var entry = { image: wx.createImage(), ready: false };
  avatars[url] = entry;
  entry.image.onload = function () {
    entry.ready = true;
    repaint();
  };
  entry.image.src = url;
}

function paint(rows, scale, request) {
  if (request !== current) return;
  clear();
  g.setTransform(scale, 0, 0, scale, 0, 0);
  var w = canvas.width / scale;
  var count = Math.min(rows.length, Math.floor(canvas.height / scale / ROW));
  var repaint = function () {
    paint(rows, scale, request);
  };
  for (var i = 0; i < count; i++) {
    var row = rows[i];
    var mid = i * ROW + ROW / 2;
    if (i > 0) {
      g.fillStyle = LINE;
      g.fillRect(8, i * ROW, w - 16, 1);
    }
    write(i + 1, 24, mid, i < 3 ? 19 : 15, MEDALS[i] || SOFT, 'center', 'bold');
    drawAvatar(row.avatar, 46, mid - 16, 32, repaint);
    write(row.name, 88, mid, 14, INK, 'left', 'bold', w - 88 - 92);
    write(row.score + ' 分', w - 12, mid, 14, INK, 'right', 'bold');
  }
}

function showRank(message) {
  var scale = message.scale > 0 ? message.scale : 1;
  var request = ++current;
  showNote(['正在读取好友成绩…'], scale);
  wx.getFriendCloudStorage({
    keyList: [message.key],
    success: function (res) {
      if (request !== current) return;
      var rows = [];
      var data = (res && res.data) || [];
      for (var i = 0; i < data.length; i++) {
        var score = readScore(data[i], message.key, message.day);
        if (score === null) continue;
        rows.push({
          name: data[i].nickname || data[i].nickName || '微信好友',
          avatar: data[i].avatarUrl || '',
          score: score,
        });
      }
      rows.sort(function (a, b) {
        return b.score - a.score;
      });
      if (rows.length === 0) showNote(['今天还没有好友上榜', '打一局今日阵局，抢下第一名'], scale);
      else paint(rows, scale, request);
    },
    fail: function () {
      if (request !== current) return;
      showNote(['没有读到好友成绩', '请在小游戏设置里允许使用微信朋友信息'], scale);
    },
  });
}

wx.onMessage(function (message) {
  if (message && message.type === 'rank') showRank(message);
});
