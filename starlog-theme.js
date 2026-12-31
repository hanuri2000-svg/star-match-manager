/* Style the isolated quiz module with the same light journal components. */
(function () {
  const css = `:host{color-scheme:light;--bg:#f8f4f7;--panel:#ffffff;--text:#49374f;--muted:#8b7892;--line:#e6dbe9}
.prediction-body{background:#f8f4f7!important;color:#49374f!important;font-family:Pretendard,'Noto Sans KR',system-ui,sans-serif!important}
.prediction-body .wrap{padding:22px!important}
.prediction-body :is(header,.card,.panel,.asl-panel,.asl-row,.asl-result>div){background:#ffffff!important;border:1px solid #e6dbe9!important;border-radius:11px!important;box-shadow:0 8px 30px #1c372206!important;color:#49374f!important}
.prediction-body :is(input,select,textarea){background:#ffffff!important;border:1px solid #dfd1e4!important;border-radius:10px!important;color:#49374f!important}
.prediction-body :is(.btn,button){border-radius:11px!important;font-weight:550!important;box-shadow:none!important}
.prediction-body .btn:not(.primary):not(.danger){background:#faf5fa!important;color:#456341!important;border:1px solid #e6dbe9!important}
.prediction-body :is(.btn.primary,.primary){background:#8e608e!important;color:white!important;border-color:#8e608e!important}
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
