/**
 * Friend ranking of the daily match. WeChat only hands out friends' data inside the separate open
 * data context (wx-minigame/openDataContext), which paints the list on a shared canvas; the game
 * can show that canvas but never read the names. Everywhere else the ranking is not available.
 */
interface OpenDataContext {
  canvas: HTMLCanvasElement;
  postMessage: (message: Record<string, unknown>) => void;
}

declare const wx:
  | undefined
  | {
      getOpenDataContext?: () => OpenDataContext;
      setUserCloudStorage?: (options: {
        KVDataList: Array<{ key: string; value: string }>;
        fail?: () => void;
      }) => void;
    };

/** Must be the same in wx-minigame/openDataContext/index.js and in the WeChat back office. */
const RANK_KEY = 'daily_score';

function getContext(): OpenDataContext | null {
  try {
    if (typeof wx === 'undefined' || !wx.getOpenDataContext) return null;
    return wx.getOpenDataContext();
  } catch {
    return null;
  }
}

export function hasFriendRank(): boolean {
  return getContext() !== null;
}

/** Stores the player's best score of the day where friends can see it. */
export function submitDailyScore(day: string, score: number): void {
  try {
    if (typeof wx === 'undefined' || !wx.setUserCloudStorage) return;
    const value = JSON.stringify({
      wxgame: { score, update_time: Math.floor(Date.now() / 1000) },
      day,
    });
    wx.setUserCloudStorage({ KVDataList: [{ key: RANK_KEY, value }], fail: () => undefined });
  } catch {
    // The ranking is an extra; the match result is already saved locally
  }
}

/** Asks the open data context to paint the list; width and height are in real pixels. */
export function requestFriendRank(day: string, width: number, height: number, scale: number): void {
  const context = getContext();
  if (!context) return;
  try {
    // Only the main context may size the shared canvas, and sizing it also clears it
    context.canvas.width = Math.round(width);
    context.canvas.height = Math.round(height);
    context.postMessage({ type: 'rank', key: RANK_KEY, day, scale });
  } catch {
    // An old WeChat version: the window keeps its hint
  }
}

export function getFriendCanvas(): HTMLCanvasElement | null {
  return getContext()?.canvas || null;
}
