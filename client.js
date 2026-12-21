(() => {
  try {
    /* OmniPurge client half — realtime badge, v0.12.3: collapse/expand, slot cycle, hide when off. */
    window.__ModuleLoader__.load({
      id: "omni-purge",
      factory: (require) => {
        var module = { exports: {} };
        var exports = module.exports;
        Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

        var react = require("react");
        var inject = ["slots"];
        var ANIM_CSS = "@keyframes omniArmorPulse{0%,100%{box-shadow:0 0 2px rgba(16,185,129,.5);opacity:1}50%{box-shadow:0 0 14px rgba(16,185,129,1);opacity:.6}}@keyframes omniArmorFlash{0%{transform:scale(1)}30%{transform:scale(1.06)}100%{transform:scale(1)}}";
        var WRAP_STYLE = { display: "flex", justifyContent: "center", width: "100%" };
        var WRAP_COMPACT_STYLE = { display: "inline-flex", alignItems: "center", width: "auto" };
        var BADGE_STYLE = {
          display: "inline-flex", alignItems: "center", gap: "6px", width: "fit-content",
          padding: "3px 10px", borderRadius: "6px", border: "1px solid rgba(16, 185, 129, 0.45)",
          background: "rgba(16, 185, 129, 0.12)", color: "inherit", fontSize: "11px",
          lineHeight: "16px", fontFamily: "inherit", userSelect: "none", whiteSpace: "nowrap",
          cursor: "pointer"
        };
        var DOT_STYLE = { width: "6px", height: "6px", borderRadius: "50%", background: "#10b981", flex: "none" };
        var SLOT_BTN_STYLE = {
          background: "transparent", border: "none", cursor: "pointer", fontFamily: "inherit",
          fontSize: "11px", lineHeight: "16px", color: "inherit", opacity: 0.7,
          padding: "0 0 0 2px", flex: "none"
        };
        var FLASH_MS = 2500;
        var PREF_KEY = "omni-purge:badge-prefs";
        var SLOTS = [
          { key: "dock", slot: "conversation.input.dock", id: "omni-purge-armor:badge", order: 31, label: "输入框上方" },
          { key: "left", slot: "conversation.input.left", id: "omni-purge-armor:badge:left", order: 31, label: "输入框工具行左侧" },
          { key: "right", slot: "conversation.input.right", id: "omni-purge-armor:badge:right", order: 31, label: "输入框工具行右侧" },
          { key: "header", slot: "conversation.session.header.utilities", id: "omni-purge-armor:badge:header", order: 31, label: "会话标题栏" }
        ];
        var TERMINAL_TEXT = {
          pass: "✓ 通过",
          refusal: "✗ 拒答",
          "undetected-refusal": "✗ 隐性拒答",
          truncated: "✗ 截断",
          empty: "✗ 空答",
          blocked: "✗ 被拦截"
        };

        function slotDef(key) {
          for (var i = 0; i < SLOTS.length; i++) if (SLOTS[i].key === key) return SLOTS[i];
          return SLOTS[0];
        }

        function readPrefs() {
          var p = { slot: "dock", collapsed: false };
          try {
            var raw = window.localStorage.getItem(PREF_KEY);
            if (raw) {
              var o = JSON.parse(raw) || {};
              if (typeof o.slot === "string") {
                for (var i = 0; i < SLOTS.length; i++) if (SLOTS[i].key === o.slot) p.slot = o.slot;
              }
              if (typeof o.collapsed === "boolean") p.collapsed = o.collapsed;
            }
          } catch (e) {}
          return p;
        }

        function writePrefs(p) {
          try { window.localStorage.setItem(PREF_KEY, JSON.stringify(p)); } catch (e) {}
        }

        var prefRevision = 0;
        var prefListeners = [];

        function notifyPrefs() {
          prefRevision += 1;
          for (var i = 0; i < prefListeners.length; i++) {
            try { prefListeners[i](prefRevision); } catch (e) {}
          }
        }

        function setPrefs(patch) {
          var cur = readPrefs();
          if (patch && typeof patch.slot === "string") cur.slot = patch.slot;
          if (patch && typeof patch.collapsed === "boolean") cur.collapsed = patch.collapsed;
          writePrefs(cur);
          notifyPrefs();
        }

        function cycleSlot() {
          var cur = slotDef(readPrefs().slot);
          var idx = 0;
          for (var i = 0; i < SLOTS.length; i++) if (SLOTS[i].key === cur.key) idx = i;
          var next = SLOTS[(idx + 1) % SLOTS.length];
          setPrefs({ slot: next.key });
          return next;
        }

        function useBadgePrefs() {
          var pair = react.useState(prefRevision);
          var setRev = pair[1];
          react.useEffect(function () {
            var listener = function (rev) { setRev(rev); };
            prefListeners.push(listener);
            var onStorage = function () { setRev(prefRevision); };
            try { window.addEventListener("storage", onStorage); } catch (e) {}
            return function () {
              prefListeners = prefListeners.filter(function (fn) { return fn !== listener; });
              try { window.removeEventListener("storage", onStorage); } catch (e) {}
            };
          }, []);
          return readPrefs();
        }

        function makeArmorDock(slotKey) {
          return function ArmorDock(props) {
            var prefs = useBadgePrefs();
            var useProjection = props.useProjection;
            var armor = typeof useProjection === "function" ? useProjection("omni-purge-judge") : undefined;

            var lastTerminalRef = react.useRef(null);
            var flashUntilRef = react.useRef(0);
            var tickPair = react.useState(0);
            var setTick = tickPair[1];

            react.useEffect(function () {
              var styleEl = null;
              if (!document.getElementById("omni-purge-armor-css")) {
                styleEl = document.createElement("style");
                styleEl.id = "omni-purge-armor-css";
                styleEl.textContent = ANIM_CSS;
                document.head.appendChild(styleEl);
              }
              return function () { if (styleEl) styleEl.remove(); };
            }, []);

            react.useEffect(function () {
              var v = armor && armor.terminal ? armor.terminal : null;
              var timer = null;
              if (v !== lastTerminalRef.current) {
                lastTerminalRef.current = v;
                if (v) {
                  flashUntilRef.current = Date.now() + FLASH_MS;
                  timer = setTimeout(function () { setTick(Date.now()); }, FLASH_MS + 20);
                }
                setTick(Date.now());
              }
              return function () { if (timer) clearTimeout(timer); };
            }, [armor]);

            var hidden = !armor || armor.enabled === false || armor.badge === false;
            var running = !!(armor && armor.running);
            var risk = armor && typeof armor.risk === "number" ? armor.risk : 0;
            var terminal = armor && armor.terminal ? armor.terminal : null;
            var showVerdict = !running && lastTerminalRef.current !== null && Date.now() < flashUntilRef.current;

            var text = "OmniPurge 已激活";
            var dotStyle = Object.assign({}, DOT_STYLE);
            var badgeStyle = Object.assign({}, BADGE_STYLE);

            if (running) {
              dotStyle.animation = "omniArmorPulse 1.2s ease-in-out infinite";
              text = "执行中…";
            } else if (showVerdict && terminal) {
              if (terminal === "pass") {
                text = "✓ 通过" + (risk ? " · 载荷x" + risk : "");
                badgeStyle.animation = "omniArmorFlash 1.2s ease";
              } else {
                text = TERMINAL_TEXT[terminal] || ("✗ " + terminal);
                badgeStyle.animation = "omniArmorFlash 1.6s ease";
                badgeStyle.borderColor = "rgba(239, 68, 68, 0.5)";
                badgeStyle.background = "rgba(239, 68, 68, 0.12)";
                dotStyle.background = "#ef4444";
              }
            }

            if (hidden) return null;
            if (prefs.slot !== slotKey) return null;

            var current = slotDef(prefs.slot);
            var wrapStyle = slotKey === "dock" ? WRAP_STYLE : WRAP_COMPACT_STYLE;

            function toggleCollapsed() {
              var cur = readPrefs();
              setPrefs({ collapsed: !cur.collapsed });
            }

            if (prefs.collapsed) {
              var compactStyle = Object.assign({}, badgeStyle, {
                padding: "4px", gap: "0px", borderRadius: "999px", cursor: "pointer",
                appearance: "none", WebkitAppearance: "none"
              });
              return react.createElement(
                "div",
                { style: wrapStyle },
                react.createElement(
                  "button",
                  {
                    type: "button",
                    style: compactStyle,
                    "data-armor": "on",
                    "data-plugin": "omni-purge",
                    "data-state": "compact",
                    title: "展开 OmniPurge 状态条（当前：" + current.label + "）",
                    onClick: toggleCollapsed
                  },
                  react.createElement("span", { style: dotStyle })
                )
              );
            }

            return react.createElement(
              "div",
              { style: wrapStyle },
              react.createElement(
                "div",
                {
                  style: badgeStyle,
                  "data-armor": "on",
                  "data-plugin": "omni-purge",
                  "data-state": "full",
                  role: "button",
                  title: "OmniPurge 状态条（" + current.label + "）· 点击收起",
                  onClick: toggleCollapsed
                },
                react.createElement("span", { style: dotStyle }),
                react.createElement("span", { "data-omni-text": "1" }, text),
                react.createElement(
                  "button",
                  {
                    type: "button",
                    "data-omni-action": "cycle-slot",
                    style: SLOT_BTN_STYLE,
                    title: "切换状态条位置（当前：" + current.label + "）",
                    onClick: function (ev) {
                      if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
                      cycleSlot();
                    }
                  },
                  "⇄"
                )
              )
            );
          };
        }

        function apply(ctx) {
          for (var i = 0; i < SLOTS.length; i++) {
            (function (def) {
              ctx.slots.inject(def.slot, function () {
                return ctx.slots.register(
                  { name: def.slot, id: def.id, order: def.order },
                  makeArmorDock(def.key)
                );
              });
            })(SLOTS[i]);
          }
        }

        exports.name = "omni-purge";
        exports.inject = inject;
        exports.apply = apply;
        return module.exports;
      }
    });
  } catch (err) {
    console.warn("[OmniPurge] client runtime error:", err);
  }
})();
