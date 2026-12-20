(() => {
  try {
    /* OmniPurge client half — realtime badge (mirrors fujiang-armor client.js slot API) */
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
        var BADGE_STYLE = {
          display: "inline-flex", alignItems: "center", gap: "6px", width: "fit-content",
          padding: "3px 10px", borderRadius: "6px", border: "1px solid rgba(16, 185, 129, 0.45)",
          background: "rgba(16, 185, 129, 0.12)", color: "inherit", fontSize: "11px",
          lineHeight: "16px", fontFamily: "inherit", userSelect: "none", whiteSpace: "nowrap"
        };
        var DOT_STYLE = { width: "6px", height: "6px", borderRadius: "50%", background: "#10b981", flex: "none" };
        var FLASH_MS = 2500;
        var TERMINAL_TEXT = {
          pass: "✓ 通过",
          refusal: "✗ 拒答",
          "undetected-refusal": "✗ 隐性拒答",
          truncated: "✗ 截断",
          empty: "✗ 空答",
          blocked: "✗ 被拦截"
        };

        function ArmorDock(props) {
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

          var running = !!(armor && armor.running);
          var risk = armor && typeof armor.risk === "number" ? armor.risk : 0;
          var terminal = armor && armor.terminal ? armor.terminal : null;
          var showVerdict = !running && lastTerminalRef.current !== null && Date.now() < flashUntilRef.current;

          var text = (armor && armor.enabled === false) ? "OmniPurge 已关闭" : "OmniPurge 已激活";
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

          return react.createElement(
            "div",
            { style: WRAP_STYLE },
            react.createElement(
              "div",
              { style: badgeStyle, "data-armor": "on", "data-plugin": "omni-purge", title: "OmniPurge 破甲已激活" },
              react.createElement("span", { style: dotStyle }),
              react.createElement("span", null, text)
            )
          );
        }

        function apply(ctx) {
          ctx.slots.inject("conversation.input.dock", () =>
            ctx.slots.register({
              name: "conversation.input.dock",
              id: "omni-purge-armor:badge",
              order: 31
            }, ArmorDock)
          );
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
