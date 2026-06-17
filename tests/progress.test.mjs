import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const source = readFileSync(new URL("../js/progress.js", import.meta.url), "utf8");

function createProgressApi(initialEntries = []) {
  const values = new Map(initialEntries);
  const events = [];
  const localStorage = {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
  };
  const window = {
    CustomEvent: class CustomEvent {
      constructor(type, init = {}) {
        this.type = type;
        this.detail = init.detail;
      }
    },
    dispatchEvent(event) {
      events.push(event);
    },
  };
  const context = vm.createContext({
    localStorage,
    window,
  });

  vm.runInContext(source, context);

  return {
    api: window.GameHubProgress,
    events,
    values,
  };
}

test("progress store falls back when saved value is not an object", () => {
  const { api } = createProgressApi([["game-hub-progress-v1", "null"]]);

  const progress = api.getGameProgress("snake");

  assert.equal(progress.plays, 0);
  assert.equal(progress.bestText, "暂无记录");
});

test("progress store falls back when games map is missing", () => {
  const { api, values } = createProgressApi([["game-hub-progress-v1", "{}"]]);

  api.recordLaunch("snake");

  const stored = JSON.parse(values.get("game-hub-progress-v1"));
  assert.equal(stored.games.snake.plays, 1);
});

test("progress store falls back when games map has invalid shape", () => {
  const { api, values } = createProgressApi([["game-hub-progress-v1", '{"games":[]}']]);

  assert.equal(api.recordBest("2048", 256), true);

  const stored = JSON.parse(values.get("game-hub-progress-v1"));
  assert.equal(stored.games["2048"].best, 256);
  assert.equal(values.get("game-hub-2048-best"), "256");
});


test("recordLaunch unlocks and dispatches the first launch achievement once", () => {
  const { api, events } = createProgressApi();

  api.recordLaunch("snake");

  const progress = api.getGameProgress("snake");
  assert.equal(progress.plays, 1);
  assert.equal(progress.unlockedAchievements, 1);
  assert.deepEqual(
    events.map((event) => [event.type, event.detail.gameId, event.detail.achievement.id]),
    [["gamehub:achievement-unlocked", "snake", "first-launch"]]
  );
});

test("recordBest unlocks score achievements without unlocking launch progress", () => {
  const { api, events, values } = createProgressApi();

  assert.equal(api.recordBest("snake", 100), true);

  const progress = api.getGameProgress("snake");
  assert.equal(progress.plays, 0);
  assert.equal(progress.best, 100);
  assert.equal(progress.unlockedAchievements, 1);
  assert.equal(values.get("game-hub-snake-best"), "100");
  assert.deepEqual(
    events.map((event) => [event.detail.gameId, event.detail.achievement.id]),
    [["snake", "best-100"]]
  );
});
