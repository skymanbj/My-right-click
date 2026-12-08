(function () {
    let toolbar = null;
    let shadow = null;
    let tooltipEl = null;
    let isToolbarCreated = false;
    let lastSelText = '';
    let addFeedbackTimer = null;
    const DEFAULT_SHORTCUTS = {
        'copy-md': 'Alt+Shift+M',
        'share-joplin': 'Alt+Shift+J',
        'copy-merge-add': 'Alt+Shift+C',
        'copy-merge-done': 'Alt+Shift+Z'
    };
    let shortcutMap = Object.assign({}, DEFAULT_SHORTCUTS);

    function formatShortcut(cmd) {
        const bound = shortcutMap[cmd];
        if (bound) return bound;
        const def = DEFAULT_SHORTCUTS[cmd];
        return def ? `未绑定 · 默认 ${def}` : '未绑定';
    }

    function refreshShortcuts() {
        if (!chrome.runtime || !chrome.runtime.id) return;
        try {
            chrome.runtime.sendMessage({ type: 'get_shortcuts' }).then(res => {
                if (res && res.ok && res.shortcuts) {
                    shortcutMap = Object.assign({}, shortcutMap, res.shortcuts);
                }
            }).catch(() => {});
        } catch (e) {}
    }

    // 创建工具栏并注入 Shadow DOM
    function createToolbar() {
        // 防重复创建机制
        if (isToolbarCreated) {
            console.log('[Toolbar] 工具栏已存在，跳过创建');
            return;
        }

        // 检查是否已存在容器
        const existingContainer = document.getElementById('my-right-click-toolbar-container');
        if (existingContainer) {
            console.log('[Toolbar] 工具栏容器已存在，隐藏后返回');
            existingContainer.style.display = 'none';
            return;
        }

        isToolbarCreated = true;

        const container = document.createElement('div');
        container.id = 'my-right-click-toolbar-container';
        container.style.position = 'absolute';
        container.style.zIndex = '2147483647';
        document.body.appendChild(container);

        shadow = container.attachShadow({ mode: 'open' });

        toolbar = document.createElement('div');
        toolbar.className = 'toolbar';

        const style = document.createElement('style');
        style.textContent = `
            * {
                box-sizing: border-box;
            }
            .toolbar {
                display: inline-flex;
                align-items: center;
                gap: 2px;
                padding: 5px 6px;
                border-radius: 14px;
                background: rgba(255, 255, 255, 0.92);
                backdrop-filter: blur(18px) saturate(180%);
                -webkit-backdrop-filter: blur(18px) saturate(180%);
                border: 1px solid rgba(15, 23, 42, 0.10);
                box-shadow:
                    0 12px 32px -4px rgba(15, 23, 42, 0.16),
                    0 4px 12px -2px rgba(15, 23, 42, 0.08),
                    inset 0 1px 0 rgba(255, 255, 255, 0.95);
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
                user-select: none;
                animation: toolbarPop 0.16s cubic-bezier(0.16, 1, 0.3, 1);
            }
            @keyframes toolbarPop {
                from { opacity: 0; transform: translateY(-4px) scale(0.98); }
                to { opacity: 1; transform: translateY(0) scale(1); }
            }
            .sep {
                width: 1px;
                height: 16px;
                margin: 0 3px;
                background: rgba(15, 23, 42, 0.12);
                flex-shrink: 0;
            }
            button {
                appearance: none;
                background: transparent;
                border: none;
                color: #1e293b;
                cursor: pointer;
                font-size: 13px;
                line-height: 1;
                height: 30px;
                padding: 0 10px;
                border-radius: 9px;
                transition: background-color 0.15s ease, color 0.15s ease, transform 0.1s ease, box-shadow 0.15s ease;
                white-space: nowrap;
                font-weight: 500;
                letter-spacing: 0.01em;
                display: inline-flex;
                align-items: center;
                justify-content: center;
            }
            button:hover {
                background: rgba(59, 130, 246, 0.10);
                color: #2563eb;
            }
            button:active {
                background: rgba(59, 130, 246, 0.18);
                transform: scale(0.95);
            }
            /* 分组微调色，更易一眼区分常用项 */
            button.accent-primary {
                color: #1d4ed8;
                background: rgba(59, 130, 246, 0.08);
                font-weight: 600;
            }
            button.accent-primary:hover {
                background: #2563eb;
                color: #ffffff;
                box-shadow: 0 2px 8px rgba(37, 99, 235, 0.28);
            }
            button.accent-add {
                color: #047857;
                background: rgba(16, 185, 129, 0.10);
                font-weight: 600;
            }
            button.accent-add:hover {
                background: #10b981;
                color: #ffffff;
                box-shadow: 0 2px 8px rgba(16, 185, 129, 0.28);
            }
            button.accent-trans:hover {
                background: rgba(139, 92, 246, 0.12);
                color: #6d28d9;
            }
            button.accent-github:hover {
                background: #1e293b;
                color: #ffffff;
            }
            button.close {
                color: #94a3b8;
                font-size: 16px;
                font-weight: 500;
                width: 28px;
                padding: 0;
                border-radius: 8px;
            }
            button.close:hover {
                background: rgba(239, 68, 68, 0.12);
                color: #ef4444;
            }
            .translation-result {
                display: none;
                position: absolute;
                top: 100%;
                left: 0;
                background: rgba(255, 255, 255, 0.96);
                backdrop-filter: blur(18px) saturate(180%);
                -webkit-backdrop-filter: blur(18px) saturate(180%);
                color: #1e293b;
                padding: 12px 14px;
                margin-top: 8px;
                border-radius: 12px;
                border: 1px solid rgba(15, 23, 42, 0.10);
                box-shadow: 0 12px 32px -4px rgba(15, 23, 42, 0.16), 0 4px 12px -2px rgba(15, 23, 42, 0.08);
                font-size: 13.5px;
                line-height: 1.55;
                min-width: 220px;
                max-width: 360px;
                z-index: 2147483647;
                word-wrap: break-word;
                animation: slideDown 0.2s cubic-bezier(0.16, 1, 0.3, 1);
            }
            @keyframes slideDown {
                from { opacity: 0; transform: translateY(-6px); }
                to { opacity: 1; transform: translateY(0); }
            }
            .tooltip {
                position: absolute;
                bottom: calc(100% + 8px);
                left: 0;
                transform: translateX(-50%);
                display: inline-flex;
                align-items: center;
                gap: 6px;
                padding: 5px 10px;
                border-radius: 8px;
                background: rgba(15, 23, 42, 0.92);
                backdrop-filter: blur(12px);
                -webkit-backdrop-filter: blur(12px);
                color: #f8fafc;
                font-size: 12px;
                font-weight: 500;
                line-height: 1.3;
                white-space: nowrap;
                box-shadow: 0 6px 20px rgba(15, 23, 42, 0.25);
                pointer-events: none;
                opacity: 0;
                visibility: hidden;
                transition: opacity 0.12s ease, transform 0.12s ease;
                z-index: 2147483647;
            }
            .tooltip.visible {
                opacity: 1;
                visibility: visible;
            }
            .tooltip kbd {
                display: inline-block;
                padding: 1px 6px;
                border-radius: 5px;
                background: rgba(255, 255, 255, 0.16);
                border: 1px solid rgba(255, 255, 255, 0.22);
                color: #ffffff;
                font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
                font-size: 11px;
                font-weight: 600;
                letter-spacing: 0.02em;
            }
            .tooltip .tip-muted {
                color: #94a3b8;
                font-size: 11px;
            }
        `;

        shadow.appendChild(style);
        shadow.appendChild(toolbar);

        tooltipEl = document.createElement('div');
        tooltipEl.className = 'tooltip';
        shadow.appendChild(tooltipEl);

        function showTooltip(targetBtn, tip, cmd, extraTip, extraCmd) {
            if (!tooltipEl || !toolbar) return;
            tooltipEl.textContent = '';

            const label = document.createElement('span');
            label.textContent = tip;
            tooltipEl.appendChild(label);

            if (cmd) {
                const kbd = document.createElement('kbd');
                kbd.textContent = formatShortcut(cmd);
                tooltipEl.appendChild(kbd);
            }
            if (extraTip && extraCmd) {
                const sepTxt = document.createElement('span');
                sepTxt.className = 'tip-muted';
                sepTxt.textContent = `· ${extraTip}`;
                tooltipEl.appendChild(sepTxt);
                const kbd2 = document.createElement('kbd');
                kbd2.textContent = formatShortcut(extraCmd);
                tooltipEl.appendChild(kbd2);
            }

            const tbRect = toolbar.getBoundingClientRect();
            const btnRect = targetBtn.getBoundingClientRect();
            const centerX = btnRect.left - tbRect.left + btnRect.width / 2;
            tooltipEl.style.left = centerX + 'px';
            tooltipEl.classList.add('visible');

            // 防止提示框超出工具栏左右范围太多
            const tipWidth = tooltipEl.offsetWidth || 120;
            const minX = tipWidth / 2;
            const maxX = Math.max(minX, tbRect.width - tipWidth / 2);
            const clampedX = Math.max(minX, Math.min(maxX, centerX));
            tooltipEl.style.left = clampedX + 'px';
        }

        function hideTooltip() {
            if (tooltipEl) tooltipEl.classList.remove('visible');
        }

        const buttons = [
            { id: 'btn-open', text: '打开', action: 'open_url', cls: 'accent-primary', tip: '在新标签页打开选中网址' },
            { id: 'btn-md', text: 'MD', action: 'copy_md', tip: '复制为 Markdown', cmd: 'copy-md' },
            { id: 'btn-joplin', text: 'Joplin', action: 'share_joplin', tip: '分享至 Joplin', cmd: 'share-joplin' },
            { id: 'btn-np', text: 'Note', action: 'share_txt_notepad', tip: '用记事本打开' },
            { id: 'btn-html', text: 'HTML', action: 'share_html', tip: '保存为本地 HTML' },
            { sep: true },
            { id: 'btn-add', text: 'Add', action: 'copy_merge_add', cls: 'accent-add', tip: '合并复制', cmd: 'copy-merge-add', extraTip: '清空', extraCmd: 'copy-merge-done' },
            { id: 'btn-qr', text: 'QR', action: 'qr_gen_sel', tip: '生成二维码' },
            { id: 'btn-ip', text: '域名/IP', action: 'extract_domain_ip', tip: '提取域名和 IP' },
            { id: 'btn-model', text: 'Model', action: 'extract_model_ids', tip: '提取模型 ID' },
            { sep: true },
            { id: 'btn-trans', text: 'Trans', action: 'translate_hover', cls: 'accent-trans', tip: '快速翻译' },
            { id: 'btn-search', text: 'Search', action: 'search_default', tip: 'Google 搜索' },
            { id: 'btn-github', text: 'GitHub', action: 'search_github', cls: 'accent-github', tip: 'GitHub 搜索' }
        ];

        buttons.forEach(btn => {
            if (btn.sep) {
                const sep = document.createElement('span');
                sep.className = 'sep';
                toolbar.appendChild(sep);
                return;
            }
            const b = document.createElement('button');
            b.id = btn.id;
            b.textContent = btn.text;
            if (btn.cls) b.className = btn.cls;
            // 阻止 mousedown 默认行为，避免点击工具栏按钮时清空页面选区
            b.onmousedown = (e) => {
                e.preventDefault();
                e.stopPropagation();
            };
            b.onmouseenter = () => showTooltip(b, btn.tip, btn.cmd, btn.extraTip, btn.extraCmd);
            b.onmouseleave = hideTooltip;
            b.onclick = (e) => {
                e.stopPropagation();
                hideTooltip();
                handleAction(btn.action);
            };
            toolbar.appendChild(b);
        });

        const closeSep = document.createElement('span');
        closeSep.className = 'sep';
        toolbar.appendChild(closeSep);

        const closeBtn = document.createElement('button');
        closeBtn.textContent = '×';
        closeBtn.className = 'close';
        closeBtn.onmousedown = (e) => {
            e.preventDefault();
            e.stopPropagation();
        };
        closeBtn.onmouseenter = () => showTooltip(closeBtn, '关闭工具栏');
        closeBtn.onmouseleave = hideTooltip;
        closeBtn.onclick = hideToolbar;
        toolbar.appendChild(closeBtn);

        const resultDiv = document.createElement('div');
        resultDiv.className = 'translation-result';
        resultDiv.id = 'trans-result';
        shadow.appendChild(resultDiv);

        container.style.display = 'none';
    }

    function handleAction(action) {
        const selText = window.getSelection().toString().trim() || lastSelText;

        if (!selText && action !== 'share_joplin') {
            return;
        }

        if (!chrome.runtime || !chrome.runtime.id) {
            alert("我的右键：扩展刚刚刷新过，请按 F5 刷新当前网页即可恢复使用。");
            return;
        }

        if (action === 'translate_hover') {
            showTransResult("翻译中...");
            // 默认翻译成中文，可以根据需要修改
            chrome.runtime.sendMessage({ type: 'translate_text', text: selText, targetLang: 'zh-CN' }, response => {
                if (response && response.success) {
                    showTransResult(response.result);
                } else {
                    showTransResult("翻译失败，请重试");
                }
            });
            return;
        }

        try {
            chrome.runtime.sendMessage({ type: 'toolbar_action', action: action, text: selText }).then(res => {
                if (action === 'copy_merge_add' && res && res.ok) {
                    if (!res.copied && res.fullText && navigator.clipboard && navigator.clipboard.writeText) {
                        navigator.clipboard.writeText(res.fullText).catch(() => { });
                    }
                    const addBtn = shadow && shadow.getElementById('btn-add');
                    if (addBtn) {
                        addBtn.textContent = `已加(${res.count})`;
                        clearTimeout(addFeedbackTimer);
                        addFeedbackTimer = setTimeout(() => { addBtn.textContent = 'Add'; }, 1200);
                    }
                }
            }).catch(e => {
                if (e && e.message && e.message.includes("Receiving end does not exist")) {
                    // Service worker 暂未启动，忽略——点击右键菜单也能触发
                } else if (e && e.message && e.message.includes("Extension context invalidated")) {
                    alert("我的右键：扩展刚刚刷新过，请按 F5 刷新当前网页即可恢复使用。");
                }
            });
        } catch (e) {
            if (e && e.message && e.message.includes("Extension context invalidated")) {
                alert("我的右键：扩展刚刚刷新过，请按 F5 刷新当前网页即可恢复使用。");
            }
        }
        if (action !== 'copy_merge_add') hideToolbar();
    }

    function showTransResult(text) {
        const resDiv = shadow.getElementById('trans-result');
        resDiv.textContent = text;
        resDiv.style.display = 'block';
    }

    function hideToolbar() {
        lastSelText = '';
        if (tooltipEl) tooltipEl.classList.remove('visible');
        if (!toolbar) return;
        const container = toolbar.parentNode.host;
        if (container) container.style.display = 'none';
        if (shadow) shadow.getElementById('trans-result').style.display = 'none';
    }

    function showToolbar(x, y) {
        if (!toolbar) createToolbar();
        if (!toolbar) return; // 创建失败则返回

        refreshShortcuts();

        const container = toolbar.parentNode.host;
        if (!container) return;

        container.style.display = 'block';
        // 按工具栏实际宽度收敛左右位置，按钮增多后也不会被屏幕右边缘裁切
        const width = toolbar.getBoundingClientRect().width || 360;
        const left = Math.max(10, Math.min(window.innerWidth - width - 10, x));
        // 定位在选中区域下方
        container.style.left = left + 'px';
        container.style.top = (y + window.scrollY + 20) + 'px';
    }

    // 监听选中事件
    document.addEventListener('mouseup', function (e) {
        // 只处理左键松开
        if (e.button !== 0) return;

        // 点击悬浮工具栏本身时不重新定位或隐藏
        if (toolbar && e.composedPath().includes(toolbar.parentNode.host)) return;

        const selection = window.getSelection();
        const selText = selection.toString().trim();

        if (selText.length > 0 && !selection.isCollapsed) {
            lastSelText = selText;
            const range = selection.getRangeAt(0);
            const rect = range.getBoundingClientRect();
            // 在选中文字的中心下方显示，最终边界收敛由 showToolbar 按实际宽度处理
            const left = rect.left + (rect.width / 2) - 120;
            showToolbar(left, rect.bottom);
        } else {
            hideToolbar();
        }
    });

    // 记录右键点击或聚焦的输入框（供「生成UUID」精准定位光标处，支持 Shadow DOM）
    function isEditableElement(el) {
        if (!el || el.nodeType !== 1) return false;
        if (el.isContentEditable) return true;
        if (el.tagName === 'TEXTAREA') return !el.disabled && !el.readOnly;
        if (el.tagName === 'INPUT') {
            const type = (el.type || 'text').toLowerCase();
            const nonText = ['button', 'submit', 'reset', 'checkbox', 'radio', 'file', 'image', 'hidden', 'range', 'color'];
            return !nonText.includes(type) && !el.disabled && !el.readOnly;
        }
        return false;
    }

    document.addEventListener('contextmenu', function (e) {
        const path = typeof e.composedPath === 'function' ? e.composedPath() : [e.target];
        let found = null;
        for (const node of path) {
            if (isEditableElement(node)) {
                found = node;
                break;
            }
        }
        window.__myRightLastEditable = found;
    }, true);

    // 监听背景消息（如果需要）
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        if (request.type === 'hide_toolbar') hideToolbar();
    });

})();
