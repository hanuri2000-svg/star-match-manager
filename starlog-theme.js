/* Style the isolated quiz module with the same light journal components. */
(function () {
  const css = `:host{color-scheme:light;--bg:#f2f3ef;--panel:#ffffff;--text:#23392e;--muted:#687c6c;--line:#dfe6dc}
.prediction-body{background:#f2f3ef!important;color:#23392e!important;font-family:Pretendard,'Noto Sans KR',system-ui,sans-serif!important}
.prediction-body .wrap{padding:22px!important}
.prediction-body :is(header,.card,.panel,.asl-panel,.asl-row,.asl-result>div){background:#ffffff!important;border:1px solid #dfe6dc!important;border-radius:11px!important;box-shadow:0 8px 30px #1c372206!important;color:#23392e!important}
.prediction-body :is(input,select,textarea){background:#ffffff!important;border:1px solid #d7e1cf!important;border-radius:10px!important;color:#23392e!important}
.prediction-body :is(.btn,button){border-radius:11px!important;font-weight:550!important;box-shadow:none!important}
.prediction-body .btn:not(.primary):not(.danger){background:#f6f9f3!important;color:#456341!important;border:1px solid #dfe6dc!important}
.prediction-body :is(.btn.primary,.primary){background:#2d6b60!important;color:white!important;border-color:#2d6b60!important}
.prediction-body :is(h1,h2,h3,.asl-title,.asl-row b){color:#355437!important}
.prediction-body .danger{color:#ab4a43!important;background:#f9ebe5!important}
@media(max-width:700px){.prediction-body .wrap{padding:12px!important}}`;
  window.applyStarlogThemeToShadow = function(root) {
    if (!root || root.querySelector('[data-starlog-shadow]')) return;
    const style = document.createElement('style');
    style.dataset.starlogShadow='1';style.textContent=css;root.appendChild(style);
  };
  document.querySelectorAll('[data-prediction-native-host]').forEach(host=>window.applyStarlogThemeToShadow(host.shadowRoot));
})();
