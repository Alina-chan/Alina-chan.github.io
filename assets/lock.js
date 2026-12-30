/* Unlocks the portfolio in the browser. Nothing is sent anywhere.

   A locked page is a shell: the form from _includes/lock-form.html and one block of data,
   <script type="application/json" id="lock-data">, written by bin/encrypt.mjs. The data holds
   the build's salt and the page encrypted with AES-256-GCM. The key comes from the passphrase
   through PBKDF2-HMAC-SHA256.

   The derived key is kept in sessionStorage, which belongs to one tab and is gone when the tab
   closes, so moving between locked pages asks once. The passphrase itself is never stored.

   The home page carries the same form with a payload that holds no page: there a correct
   passphrase stores the key and leads to the portfolio. */
(function () {
  "use strict";

  const STORE = "portfolio-key";
  const root = document.documentElement;

  const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  const toBase64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));

  function stored() {
    try { return JSON.parse(sessionStorage.getItem(STORE)); } catch (error) { return null; }
  }
  function forget() {
    try { sessionStorage.removeItem(STORE); } catch (error) { /* storage is off: nothing was kept */ }
  }

  // Set before the body is drawn, so the form stays out of sight while a stored key is tried.
  if (stored()) root.classList.add("has-key");

  async function deriveKey(passphrase, data) {
    const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt: fromBase64(data.salt), iterations: data.iterations }, material, 256);
    return new Uint8Array(bits);
  }

  /* The decrypted page, or null when the key is wrong. AES-GCM fails closed: a wrong key and
     tampered data both end here. */
  async function open(rawKey, data) {
    try {
      const key = await crypto.subtle.importKey("raw", rawKey, "AES-GCM", false, ["decrypt"]);
      const plain = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: fromBase64(data.nonce), additionalData: new TextEncoder().encode(data.aad) },
        key, fromBase64(data.data));
      return JSON.parse(new TextDecoder().decode(plain));
    } catch (error) {
      return null;
    }
  }

  /* Scripts that arrive as HTML do not run, so each is replaced by a fresh element. The order
     is the order a browser would have used: scripts in the page as they come, each finished
     before the next starts, then the deferred ones. The charts' inline functions are therefore
     defined before interactive.js looks for them. */
  async function runScripts(container) {
    const runnable = Array.from(container.querySelectorAll("script"))
      .filter((script) => !script.type || /^(text\/javascript|module)$/.test(script.type));
    const deferred = (script) => script.hasAttribute("src") && script.hasAttribute("defer");
    const ordered = runnable.filter((script) => !deferred(script)).concat(runnable.filter(deferred));
    for (const old of ordered) {
      await new Promise((done) => {
        const fresh = document.createElement("script");
        Array.from(old.attributes).forEach((attribute) => {
          if (attribute.name !== "defer") fresh.setAttribute(attribute.name, attribute.value);
        });
        if (old.hasAttribute("src")) {
          fresh.async = false;
          // A library that cannot load must not stop the scripts after it.
          fresh.onload = fresh.onerror = done;
        } else {
          fresh.textContent = old.textContent;
        }
        old.replaceWith(fresh);
        if (!old.hasAttribute("src")) done();
      });
    }
  }

  function lockAgain() {
    forget();
    location.reload();
  }

  function addLockControl() {
    const nav = document.querySelector(".bar nav");
    if (!nav || nav.querySelector(".bar-lock")) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "bar-lock";
    button.textContent = "Lock";
    button.setAttribute("aria-label", "Lock the portfolio in this tab");
    button.addEventListener("click", lockAgain);
    nav.append(button);
  }

  /* The address may point at a heading inside the page that has only now arrived. Diagrams
     drawn a moment later move the page, so the jump is repeated until the reader scrolls. */
  function goToHash() {
    if (location.hash.length < 2) return;
    let target = null;
    try { target = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch (error) { return; }
    if (!target) return;
    let moved = false;
    const stop = () => { moved = true; };
    ["wheel", "touchstart", "keydown", "mousedown"].forEach((name) => window.addEventListener(name, stop, { once: true, passive: true }));
    const jump = () => { if (!moved) target.scrollIntoView({ behavior: "instant", block: "start" }); };
    jump();
    [400, 1200, 2500].forEach((wait) => setTimeout(jump, wait));
  }

  async function showPage(page, byHand) {
    document.title = page.title;
    document.body.className = page.bodyClass;
    document.body.innerHTML = page.html;
    root.classList.remove("has-key");
    root.classList.add("is-unlocked");
    addLockControl();
    await runScripts(document.body);
    const main = document.getElementById("main");
    if (byHand && main) main.focus({ preventScroll: true });
    goToHash();
  }

  function start() {
    const box = document.querySelector("[data-lock]");
    const source = document.getElementById("lock-data");
    if (!box || !source) { root.classList.remove("has-key"); return; }

    const data = JSON.parse(source.textContent);
    const form = box.querySelector("form");
    const input = form.querySelector("input");
    const submit = form.querySelector('[type="submit"]');
    const show = form.querySelector(".lock-show");
    const error = form.querySelector(".lock-error");
    const status = form.querySelector(".lock-status");
    const opened = box.querySelector(".lock-open");

    function fail(message) {
      status.textContent = "";
      error.textContent = message;
      input.setAttribute("aria-invalid", "true");
      submit.disabled = false;
      input.focus();
      input.select();
    }

    /* What a correct key leads to: the page itself, or on the home page the way in. */
    async function unlocked(page, byHand) {
      if (page.html) return showPage(page, byHand);
      if (byHand) { location.href = opened.querySelector("a").href; return; }
      form.hidden = true;
      opened.hidden = false;
      root.classList.remove("has-key");
      root.classList.add("is-unlocked");
    }

    show.addEventListener("click", () => {
      const visible = input.type === "text";
      input.type = visible ? "password" : "text";
      show.textContent = visible ? "Show" : "Hide";
      show.setAttribute("aria-pressed", String(!visible));
      show.setAttribute("aria-label", visible ? "Show the passphrase" : "Hide the passphrase");
    });
    box.querySelector("[data-lock-again]").addEventListener("click", lockAgain);
    input.addEventListener("input", () => {
      if (!error.textContent) return;
      error.textContent = "";
      input.removeAttribute("aria-invalid");
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (submit.disabled) return;
      if (!input.value) return fail("Enter the passphrase.");
      if (!window.crypto || !crypto.subtle) return fail("This browser can't unlock the page. Try a current browser over https.");
      error.textContent = "";
      input.removeAttribute("aria-invalid");
      submit.disabled = true;
      status.textContent = "Unlocking…";
      const rawKey = await deriveKey(input.value, data);
      const page = await open(rawKey, data);
      if (!page) return fail("That passphrase didn't unlock the page. Check it and try again.");
      try {
        sessionStorage.setItem(STORE, JSON.stringify({ salt: data.salt, key: toBase64(rawKey) }));
      } catch (error) { /* storage is off: this page still opens, the next one asks again */ }
      input.value = "";
      await unlocked(page, true);
    });

    // A key kept by this tab opens the page without asking. A key from an older build does
    // not fit the new salt, so it is dropped and the form shows.
    const kept = stored();
    const usable = kept && kept.salt === data.salt && window.crypto && crypto.subtle;
    if (!usable) {
      if (kept) forget();
      root.classList.remove("has-key");
      return;
    }
    open(fromBase64(kept.key), data).then((page) => {
      if (page) return unlocked(page, false);
      forget();
      root.classList.remove("has-key");
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();

  // Going back to a page the browser kept in memory must not show it after the tab was locked.
  window.addEventListener("pageshow", (event) => {
    if (event.persisted && root.classList.contains("is-unlocked") && !stored()) location.reload();
  });
})();
