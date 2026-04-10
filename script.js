(function() {
    "use strict";

    // --- 1. APP STATE ---
    let state = {
        currentId: null,
        contextId: null,
        autoRun: true,
        fontSize: 14,
        themeIdx: 0
    };

    const themes = ['', 'theme-cyber', 'theme-gold'];

    // --- 2. UI ELEMENTS ---
    const ui = {
        html: document.getElementById("html"),
        css: document.getElementById("css"),
        js: document.getElementById("js"),
        output: document.getElementById("output"),
        menu: document.getElementById("contextMenu"),
        list: document.getElementById("projectList"),
        title: document.getElementById("displayTitle"),
        status: document.getElementById("statusIndicator"),
        logs: document.getElementById("consoleLogs")
    };

    /**
     * 3. CONTEXT MENU HANDLERS
     */
    window.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        const homeScreen = document.getElementById("home");
        const isHome = homeScreen && homeScreen.classList.contains("active");
        
        document.getElementById("homeCtx").style.display = isHome ? 'block' : 'none';
        document.getElementById("editorCtx").style.display = isHome ? 'none' : 'block';

        if (isHome) {
            const card = e.target.closest('.project-card');
            if (!card) return;
            state.contextId = card.innerText;
        }

        ui.menu.style.display = "block";
        ui.menu.style.left = e.clientX + "px";
        ui.menu.style.top = e.clientY + "px";
    });

    window.addEventListener('click', () => ui.menu.style.display = "none");

    /**
     * 4. CODEPEN-STYLE EXECUTION ENGINE
     */
    window.run = () => {
        const frame = ui.output.contentDocument || ui.output.contentWindow.document;
        
        // Define default styles to match the editor's visual output
        const baseStyle = `
            <style>
                body { 
                    color: #000000; 
                    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; 
                    margin: 20px; 
                    background-color: #ffffff;
                } 
                ${ui.css.value}
            </style>`;
        
        // Bridge allows console.log from inside the iframe to appear in your custom console
        const bridge = `
            <script>
                (function() {
                    const transmit = (msg) => {
                        window.parent.postMessage({type: 'system_log', payload: msg}, '*');
                    };
                    console.log = (...args) => {
                        transmit(args.length > 1 ? args.map(a => String(a)).join(' ') : args[0]);
                    };
                    window.onerror = (msg, url, line) => {
                        transmit("❌ Runtime Error: " + msg + " (Line " + line + ")");
                    };
                })();
            <\/script>
        `;

        const renderString = `
            <!DOCTYPE html>
            <html lang="en">
            <head>
                <meta charset="UTF-8">
                ${baseStyle}
            </head>
            <body>
                ${ui.html.value}
                ${bridge}
                <script>
                    try {
                        ${ui.js.value}
                    } catch (e) {
                        console.log("❌ Syntax Error: " + e.message);
                    }
                <\/script>
            </body>
            </html>
        `;

        frame.open();
        frame.write(renderString);
        frame.close();
    };

    /**
     * 5. DEBOUNCED INPUT OBSERVERS
     * Updates the preview 300ms after you stop typing to keep performance high.
     */
    let renderTimeout;
    [ui.html, ui.css, ui.js].forEach(area => {
        area.addEventListener('input', () => { 
            if(state.autoRun) {
                clearTimeout(renderTimeout);
                renderTimeout = setTimeout(run, 300);
            }
        });
    });

    // Logging Channel
    window.addEventListener('message', (e) => {
        if (e.data.type === 'system_log') {
            const row = document.createElement("div");
            row.className = "log-line";
            const payload = e.data.payload;
            row.innerText = "> " + (typeof payload === 'object' ? JSON.stringify(payload) : payload);
            ui.logs.appendChild(row);
            ui.logs.scrollTop = ui.logs.scrollHeight;
        }
    });

    /**
     * 6. EXPORT PROTOCOL (ZIP)
     */
    const generateZip = async (htmlVal, cssVal, jsVal, fileName) => {
        if (typeof JSZip === 'undefined') {
            alert("JSZip library not loaded.");
            return;
        }
        const archive = new JSZip();
        const fullHtml = `<!DOCTYPE html><html><head><meta charset="UTF-8"><link rel="stylesheet" href="style.css"></head><body>${htmlVal}<script src="script.js"></script></body></html>`;
        
        archive.file("index.html", fullHtml);
        archive.file("style.css", cssVal);
        archive.file("script.js", jsVal);

        const content = await archive.generateAsync({type: "blob"});
        const anchor = document.createElement("a");
        anchor.href = URL.createObjectURL(content);
        anchor.download = fileName.replace(/\s+/g, '_') + "_Package.zip";
        anchor.click();
    };

    window.downloadAsZip = () => {
        generateZip(ui.html.value, ui.css.value, ui.js.value, state.currentId || "Untitled");
    };

    window.homeDownloadZip = () => {
        if (!state.contextId) return;
        const db = JSON.parse(localStorage.getItem("CODEAREA_V4") || "{}");
        const p = db[state.contextId];
        generateZip(p.h, p.c, p.j, state.contextId);
    };

    /**
     * 7. DATA PERSISTENCE
     */
    window.saveProject = () => {
        if (state.currentId) {
            performStorage(state.currentId);
        } else {
            document.getElementById("saveModal").style.display = "flex";
        }
    };

    window.confirmSave = () => {
        const input = document.getElementById("newProjName");
        const val = input.value.trim();
        if (val) {
            performStorage(val);
            closeModal();
            input.value = "";
        }
    };

    function performStorage(id) {
        const db = JSON.parse(localStorage.getItem("CODEAREA_V4") || "{}");
        db[id] = { h: ui.html.value, c: ui.css.value, j: ui.js.value };
        localStorage.setItem("CODEAREA_V4", JSON.stringify(db));
        state.currentId = id;
        ui.title.innerText = id;
        
        const btn = document.querySelector(".save-btn");
        const originalText = btn.innerText;
        btn.innerText = "COMMIT SUCCESS";
        btn.style.background = "#00ff88";
        setTimeout(() => {
            btn.innerText = originalText;
            btn.style.background = "";
        }, 1200);
    }

    /**
     * 8. NAVIGATION & UI LOGIC
     */
    window.loadRepository = () => {
        ui.list.innerHTML = "";
        const db = JSON.parse(localStorage.getItem("CODEAREA_V4") || "{}");
        const keys = Object.keys(db);
        
        if(keys.length === 0) {
            ui.list.innerHTML = "<p style='opacity:0.5'>No projects found in storage.</p>";
        }

        keys.forEach(name => {
            const card = document.createElement("div");
            card.className = "project-card";
            card.innerText = name;
            card.onclick = () => launchProject(name);
            ui.list.appendChild(card);
        });
    };

    function launchProject(id) {
        const db = JSON.parse(localStorage.getItem("CODEAREA_V4") || "{}");
        if(!db[id]) return;
        ui.html.value = db[id].h; 
        ui.css.value = db[id].c; 
        ui.js.value = db[id].j;
        state.currentId = id;
        ui.title.innerText = id;
        navigate("editor");
        run();
    }

    window.menuAction = (type) => {
        if (!state.contextId) return;
        const db = JSON.parse(localStorage.getItem("CODEAREA_V4") || "{}");
        
        if (type === 'open') {
            launchProject(state.contextId);
        } else if (type === 'delete') {
            if(confirm(`Delete "${state.contextId}"?`)) {
                delete db[state.contextId];
                localStorage.setItem("CODEAREA_V4", JSON.stringify(db));
                loadRepository();
            }
        } else if (type === 'duplicate') {
            const newName = state.contextId + "_clone";
            db[newName] = {...db[state.contextId]};
            localStorage.setItem("CODEAREA_V4", JSON.stringify(db));
            loadRepository();
        }
    };

    window.newProject = () => {
        ui.html.value = "<h1>New Project</h1>\n<p>Start coding here...</p>"; 
        ui.css.value = "h1 { color: #00ff88; }\nbody { background: #121212; color: #fff; }"; 
        ui.js.value = "console.log('Environment Ready');";
        state.currentId = null; 
        ui.title.innerText = "Drafting";
        navigate("editor"); 
        run();
    };

    function navigate(id) {
        document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
        document.getElementById(id).classList.add("active");
        const saveBox = document.getElementById("saveBox");
        if(saveBox) saveBox.style.display = (id === "editor" ? "block" : "none");
    }

    // UTILITY BUTTONS
    window.backHome = () => { navigate("home"); loadRepository(); };
    window.closeModal = () => document.getElementById("saveModal").style.display = "none";
    window.toggleAutoRun = () => { 
        state.autoRun = !state.autoRun; 
        ui.status.innerText = "Auto-Run: " + (state.autoRun ? "ON" : "OFF"); 
    };
    window.cycleTheme = () => { 
        state.themeIdx = (state.themeIdx + 1) % themes.length; 
        document.body.className = themes[state.themeIdx]; 
    };
    window.changeFontSize = (val) => { 
        state.fontSize += val; 
        [ui.html, ui.css, ui.js].forEach(t => t.style.fontSize = state.fontSize + "px"); 
    };
    window.clearConsole = () => ui.logs.innerHTML = "";

    // INITIALIZE
    loadRepository();
})();