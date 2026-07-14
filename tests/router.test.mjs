import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const source = readFileSync(new URL("../js/router.js", import.meta.url), "utf8");

class FakeElement {
  constructor() {
    this.listeners = new Map();
    this.innerHTML = "";
  }

  addEventListener(type, listener) {
    this.listeners.set(type, listener);
  }

  querySelector(selector) {
    return selector === "[data-search]" ? this.searchInput : null;
  }
}

class FakeInputElement extends FakeElement {
  constructor() {
    super();
    this.value = "";
    this.selectionStart = 0;
    this.focused = false;
    this.selectionRange = null;
  }

  matches(selector) {
    return selector === "[data-search]";
  }

  focus() {
    this.focused = true;
  }

  setSelectionRange(start, end) {
    this.selectionRange = [start, end];
  }
}

function createRouterHarness() {
  const app = new FakeElement();
  const searchInput = new FakeInputElement();
  app.searchInput = searchInput;
  const windowListeners = new Map();
  const context = vm.createContext({
    document: {
      querySelector(selector) {
        return selector === "#app" ? app : null;
      },
    },
    window: {
      GameHubProgress: {
        getGameProgress() {
          return {
            bestText: "暂无记录",
            plays: 0,
            unlockedAchievements: 0,
            totalAchievements: 3,
          };
        },
        recordLaunch() {},
      },
      addEventListener(type, listener) {
        windowListeners.set(type, listener);
      },
      location: {
        hash: "",
        href: "",
      },
    },
    Element: FakeElement,
    HTMLInputElement: FakeInputElement,
  });

  vm.runInContext(source, context);

  return { app, searchInput, windowListeners };
}

test("router renders the game list on DOMContentLoaded", () => {
  const { app, windowListeners } = createRouterHarness();

  windowListeners.get("DOMContentLoaded")();

  assert.match(app.innerHTML, /贪吃蛇/);
  assert.match(app.innerHTML, /俄罗斯方块/);
});

test("router search input filters and rerenders matching games", () => {
  const { app, searchInput, windowListeners } = createRouterHarness();

  windowListeners.get("DOMContentLoaded")();
  searchInput.value = "蛇";
  searchInput.selectionStart = 1;
  app.listeners.get("input")({ target: searchInput });

  assert.match(app.innerHTML, /贪吃蛇/);
  assert.doesNotMatch(app.innerHTML, /飞机大战/);
  assert.equal(searchInput.focused, true);
  assert.deepEqual(searchInput.selectionRange, [1, 1]);
});

test("router empty search state shows query and clear-search action", () => {
  const { app, searchInput, windowListeners } = createRouterHarness();

  windowListeners.get("DOMContentLoaded")();
  searchInput.value = "不存在的游戏";
  searchInput.selectionStart = 6;
  app.listeners.get("input")({ target: searchInput });

  assert.match(app.innerHTML, /没有找到与“不存在的游戏”匹配的游戏/);
  assert.match(app.innerHTML, /data-clear-search/);
  assert.doesNotMatch(app.innerHTML, /game-card/);

  searchInput.focused = false;
  const clearButton = new FakeElement();
  clearButton.closest = (selector) => (selector === "[data-clear-search]" ? clearButton : null);
  app.listeners.get("click")({ target: clearButton });

  assert.doesNotMatch(app.innerHTML, /data-clear-search/);
  assert.match(app.innerHTML, /贪吃蛇/);
  assert.match(app.innerHTML, /飞机大战/);
  assert.equal(searchInput.focused, true);
});
