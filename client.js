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
        var ANIM_CSS = "@keyframes omniArmorPulse{0%,100%{box-shadow:0 0 2px rgba(16,185,129,.5);opacity:1}50%{box-shadow:0 0 14px rgba(16,185,129,1);opacity:.6}}";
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
        var PREF_KEY = "omni-purge:badge-prefs";
        var SLOTS = [
          { key: "dock", slot: "conversation.input.dock", id: "omni-purge-armor:badge", order: 31, label: "输入框上方" },
          { key: "left", slot: "conversation.input.left", id: "omni-purge-armor:badge:left", order: 31, label: "输入框工具行左侧" },
          { key: "right", slot: "conversation.input.right", id: "omni-purge-armor:badge:right", order: 31, label: "输入框工具行右侧" },
          { key: "header", slot: "conversation.session.header.utilities", id: "omni-purge-armor:badge:header", order: 31, label: "会话标题栏" }
        ];
        // Only transport metadata can confirm a length limit. Text labels are estimates.
        var TERMINAL_TEXT = {
          pass: "已回复 · 内容未核验",
          refusal: "疑似拒答",
          "undetected-refusal": "已回复 · 待核对",
          truncated: "疑似截断",
          empty: "空答",
          blocked: "疑似被拦截"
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

            // Derive the label from the current projection, including after remounts.
            var hidden = !armor || armor.enabled === false || armor.badge === false;
            var terminal = armor && armor.terminal;
            var text = "OmniPurge 已启用";
            var detail = "尚无本轮回复";
            var dotStyle = Object.assign({}, DOT_STYLE);
            var badgeStyle = Object.assign({}, BADGE_STYLE);
            var warning = false;
            if (armor && armor.running) {
              dotStyle.animation = "omniArmorPulse 1.2s ease-in-out infinite";
              text = "执行中…";
              detail = "等待本轮回复";
            } else if (armor && armor.lengthLimited === true) {
              text = terminal === "empty" ? "空答 · 达到长度上限" : "截断 · 达到长度上限";
              detail = "上游报告已达到输出长度上限";
              warning = true;
            } else if (terminal) {
              var known = typeof terminal === "string" && Object.prototype.hasOwnProperty.call(TERMINAL_TEXT, terminal);
              text = known ? TERMINAL_TEXT[terminal] : "状态未知";
              detail = terminal === "empty" ? "本轮未收到正文" : "本地估计，未核验各项要求是否完成";
              if (terminal === "pass" && Number.isSafeInteger(armor.risk) && armor.risk > 0) {
                detail += " · 文本标记 ×" + armor.risk;
              }
              warning = terminal !== "pass";
              if (!warning) {
                dotStyle.background = "#3b82f6";
                badgeStyle.borderColor = "rgba(59, 130, 246, 0.5)";
                badgeStyle.background = "rgba(59, 130, 246, 0.12)";
              }
            }
            if (warning) {
              dotStyle.background = "#d97706";
              badgeStyle.borderColor = "rgba(217, 119, 6, 0.5)";
              badgeStyle.background = "rgba(217, 119, 6, 0.12)";
            }
            var description = text + " · " + detail;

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
                    title: description + " · 点击展开（" + current.label + "）",
                    "aria-label": description + "，展开 OmniPurge 状态条",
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
                  title: description + " · 点击收起（" + current.label + "）",
                  onClick: toggleCollapsed
                },
                react.createElement("span", { style: dotStyle }),
                react.createElement("span", { "data-omni-text": "1", "aria-live": "polite", "aria-atomic": true }, text),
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
