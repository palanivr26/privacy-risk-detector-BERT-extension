(() => {
  const BACKEND_URL = "http://127.0.0.1:8000/analyze_app";
  let lastAnalyzedApp = null;
  let lastAnalyzedTS = 0;
  let bypassUntil = 0;


  function createOrUpdateBadge(status, color = "#10b981", tooltip = "BERT Privacy Risk Interceptor is monitoring installs") {
    let badge = document.getElementById("bert-floating-badge");
    if (!badge) {
      badge = document.createElement("div");
      badge.id = "bert-floating-badge";
      badge.style.position = "fixed";
      badge.style.bottom = "12px";
      badge.style.right = "12px";
      badge.style.padding = "8px 12px";
      badge.style.borderRadius = "20px";
      badge.style.boxShadow = "0 2px 8px rgba(0,0,0,0.2)";
      badge.style.fontFamily = "Inter, Arial, sans-serif";
      badge.style.fontSize = "13px";
      badge.style.fontWeight = "600";
      badge.style.zIndex = "9999999";
      badge.style.background = color;
      badge.style.color = "white";
      badge.style.transition = "all 0.3s ease";
      badge.style.cursor = "pointer";
      badge.title = tooltip;
      badge.addEventListener("click", () => {
        alert("BERT Interceptor is active.\nInstall actions will be analyzed for privacy risk.");
      });
      document.body.appendChild(badge);
    }
    badge.innerText = status;
    badge.style.background = color;
    badge.title = tooltip;
  }

  
  createOrUpdateBadge(" BERT Active");

  function updateBadgeBasedOnDecision(decision) {
    if (decision === "Block") {
      createOrUpdateBadge("🚫 Blocked", "#ef4444", "This app is flagged as risky");
    } else if (decision === "Warn") {
      createOrUpdateBadge("⚠️ Warning", "#f59e0b", "This app may pose privacy risks");
    } else {
      createOrUpdateBadge("✅ Safe", "#10b981", "This app passed privacy check");
    }
  }

 
  function getAppIdFromUrl() {
    try {
      const u = new URL(window.location.href);
      return u.searchParams.get("id");
    } catch {
      return null;
    }
  }


  function showModal(title, htmlContent, actions = []) {
    const old = document.getElementById("bert-interceptor-modal");
    if (old) old.remove();

    const wrapper = document.createElement("div");
    wrapper.id = "bert-interceptor-modal";
    wrapper.style.position = "fixed";
    wrapper.style.top = "12px";
    wrapper.style.right = "12px";
    wrapper.style.zIndex = "9999999";
    wrapper.style.maxWidth = "420px";
    wrapper.style.fontFamily = "Inter, Arial, sans-serif";

    const box = document.createElement("div");
    box.style.background = "white";
    box.style.color = "#111";
    box.style.border = "1px solid #ddd";
    box.style.boxShadow = "0 10px 30px rgba(0,0,0,0.15)";
    box.style.borderRadius = "10px";
    box.style.padding = "14px";
    box.style.width = "100%";
    box.style.boxSizing = "border-box";

    const h = document.createElement("div");
    h.style.fontWeight = "700";
    h.style.marginBottom = "8px";
    h.innerText = title;
    box.appendChild(h);

    const content = document.createElement("div");
    content.style.fontSize = "13px";
    content.style.lineHeight = "1.3";
    content.innerHTML = htmlContent;
    box.appendChild(content);

    const footer = document.createElement("div");
    footer.style.marginTop = "10px";
    footer.style.display = "flex";
    footer.style.gap = "8px";
    footer.style.justifyContent = "flex-end";

    actions.forEach(act => {
      const btn = document.createElement("button");
      btn.innerText = act.label;
      btn.style.padding = "8px 10px";
      btn.style.borderRadius = "8px";
      btn.style.border = "none";
      btn.style.cursor = "pointer";
      btn.style.fontWeight = "600";
      btn.style.fontSize = "13px";
      if (act.style === "danger") {
        btn.style.background = "#ef4444";
        btn.style.color = "white";
      } else if (act.style === "primary") {
        btn.style.background = "#0ea5a1";
        btn.style.color = "white";
      } else {
        btn.style.background = "#f3f4f6";
        btn.style.color = "#111827";
      }
      btn.addEventListener("click", act.onClick);
      footer.appendChild(btn);
    });

    box.appendChild(footer);
    wrapper.appendChild(box);
    document.body.appendChild(wrapper);
  }

  function removeModal() {
    const old = document.getElementById("bert-interceptor-modal");
    if (old) old.remove();
  }


  async function analyzeApp(appId) {
    const resp = await fetch(BACKEND_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ app_id: appId, platform: "play" })
    });
    if (!resp.ok) throw new Error(`Server error ${resp.status}`);
    return await resp.json();
  }

  
  async function handleInstallClick(evt, clickedElement) {
    try {
      const now = Date.now();
      if (now < bypassUntil) return;

      const appId = getAppIdFromUrl();
      if (!appId) return;

      if (lastAnalyzedApp === appId && now - lastAnalyzedTS < 30000) return;

      evt.preventDefault();
      evt.stopImmediatePropagation();

      showModal("Analyzing privacy policy...", "Fetching and analyzing app privacy policy...");

      let data;
      try {
        data = await analyzeApp(appId);
      } catch (err) {
        removeModal();
        showModal("Analysis failed", `<div>${String(err.message || err)}</div>`, [
          { label: "Close", onClick: () => removeModal() }
        ]);
        return;
      }

      lastAnalyzedApp = appId;
      lastAnalyzedTS = now;

      const decision = data.decision?.decision || "Allow";
      updateBadgeBasedOnDecision(decision);
      const topLabel = data.decision?.top_label || "";
      const conf = typeof data.decision?.confidence === "number"
        ? (data.decision.confidence * 100).toFixed(1) + "%"
        : "";

      const html = `
        <div style="margin-bottom:6px">Decision: <strong>${decision}</strong></div>
        <div style="font-size:13px;color:#374151">Top label: <strong>${topLabel}</strong> (${conf})</div>
        <div style="margin-top:8px;font-size:13px;color:#374151">
          Privacy policy: <a target="_blank" rel="noreferrer noopener" href="${data.privacy_url || '#'}">
          ${data.privacy_url || 'not found'}</a>
        </div>
      `;

      if (decision === "Block") {
        showModal("Installation blocked", html + "<div style='margin-top:8px;color:#991b1b'>This app is flagged as risky. Installation is blocked.</div>", [
          { label: "Close", style: "danger", onClick: () => removeModal() }
        ]);
        return;
      }

      if (decision === "Warn") {
        showModal("Warning", html + "<div style='margin-top:8px;color:#92400e'>This app may be risky. Proceed with caution.</div>", [
          { label: "Cancel install", onClick: () => removeModal() },
          { label: "Proceed anyway", style: "primary", onClick: () => { removeModal(); proceedWithOriginal(clickedElement); } }
        ]);
        return;
      }

      removeModal();
      proceedWithOriginal(clickedElement);
    } catch (e) {
      console.error("handleInstallClick error:", e);
      removeModal();
    }
  }

  function proceedWithOriginal(el) {
    bypassUntil = Date.now() + 3000;
    try {
      el.click();
    } catch (e) {
      if (el.tagName === "A" && el.href) window.location.href = el.href;
    }
  }

  function isInstallLikeText(text) {
    if (!text) return false;
    const t = text.trim().toLowerCase();
    return /install|get|install on device|add to device|install on more devices/.test(t);
  }

  function findClickableAncestor(node) {
    let el = node;
    while (el && el !== document.body) {
      if (el.tagName === "BUTTON" || el.tagName === "A" || el.getAttribute("role") === "button") return el;
      el = el.parentElement;
    }
    return null;
  }

  document.addEventListener("click", (e) => {
    const clickable = findClickableAncestor(e.target);
    if (!clickable) return;
    const text = (clickable.innerText || clickable.textContent || "").trim();
    if (isInstallLikeText(text)) handleInstallClick(e, clickable);
  }, true);

  new MutationObserver(() => {}).observe(document, { childList: true, subtree: true });

  console.log("[BERT-Interceptor] active on Play Store pages.");
})();