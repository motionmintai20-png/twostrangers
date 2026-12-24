// TwoStangers Frontend

// Render / Localhost Socket Connection Fix
const socket = io({
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    timeout: 20000
});

// ---------- Theme Switcher (3 Themes) ----------
const themeToggle = document.getElementById("themeToggle");
const THEMES = ["dark", "light", "aurora"];
const THEME_ICONS = { dark: "🌙", light: "☀️", aurora: "⚡" };

let currentTheme = localStorage.getItem("ts_theme") || "dark";

function applyTheme(theme) {
    document.body.classList.remove("theme-light", "theme-aurora");
    if (theme === "light") document.body.classList.add("theme-light");
    if (theme === "aurora") document.body.classList.add("theme-aurora");
    themeToggle.textContent = THEME_ICONS[theme] || "🌙";
    localStorage.setItem("ts_theme", theme);
}

applyTheme(currentTheme);

themeToggle.addEventListener("click", () => {
    const idx = THEMES.indexOf(currentTheme);
    currentTheme = THEMES[(idx + 1) % THEMES.length];
    applyTheme(currentTheme);
});

// ---------- Elements ----------
const startButton   = document.getElementById("startChat");
const chatSection   = document.getElementById("chatSection");
const chatMessages  = document.getElementById("chatMessages");
const messageInput  = document.getElementById("messageInput");
const sendButton    = document.getElementById("sendMessage");
const nextButton    = document.getElementById("nextChat");
const chatStatus    = document.getElementById("chatStatus");
const reportButton  = document.getElementById("reportButton");
const imageButton   = document.getElementById("imageButton");
const imageInput    = document.getElementById("imageInput");
const exitChatBtn   = document.getElementById("exitChatButton");

// Lightbox
const imageLightbox    = document.getElementById("imageLightbox");
const lightboxImage    = document.getElementById("lightboxImage");
const closeLightboxBtn = document.getElementById("closeLightboxBtn");
const downloadImageBtn = document.getElementById("downloadImageBtn");

// Edit Modal
const editModal        = document.getElementById("editModal");
const editMessageInput = document.getElementById("editMessageInput");
const cancelEditBtn    = document.getElementById("cancelEditBtn");
const saveEditBtn      = document.getElementById("saveEditBtn");

let editingMessageId = null;

// ---------- Helpers ----------
function getPreferences() {
    return {
        country:  document.getElementById("country")?.value  || "any",
        gender:   document.getElementById("gender")?.value   || "any",
        myGender: document.getElementById("myGender")?.value || "any",
        interest: document.getElementById("interest")?.value || "any"
    };
}

function openChatUI() {
    chatSection.style.display = "flex";
    document.body.classList.add("chat-open");
}

function closeChatUI() {
    chatSection.style.display = "none";
    document.body.classList.remove("chat-open");
}
function setChatControls({ input, send, image, report }) {
    if (messageInput) messageInput.disabled = input;
    if (sendButton)   sendButton.disabled = send;
    if (imageButton)  imageButton.disabled = image;
    if (reportButton) reportButton.disabled = report;
}

function generateId(prefix = "m") {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

// ---------- Online Count ----------
socket.on("online-count", (count) => {
    const el = document.getElementById("onlineCount");
    if (el) el.textContent = count;
});

socket.on("connect", () => console.log("Connected to TwoStangers Server"));
socket.on("disconnect", () => console.log("Disconnected from server"));

// ---------- Start Chat ----------
startButton.addEventListener("click", () => {
    if (!socket.connected) {
        alert("Server connection unavailable. Please wait a moment and try again.");
        return;
    }

    socket.emit("find-stranger", getPreferences());
    startButton.disabled = true;
    startButton.querySelector("span").textContent = "Searching...";
});

// ---------- Searching ----------
socket.on("searching", () => {
    startButton.querySelector("span").textContent = "Finding Stranger...";
    openChatUI();

    chatStatus.textContent = "Searching for a stranger...";
    chatMessages.innerHTML = `<div class="system-message">Searching for a stranger...</div>`;

    setChatControls({ input: true, send: true, image: true, report: true });
});

// ---------- Search Error ----------
socket.on("search-error", (message) => {
    alert(message || "Could not search right now.");
    startButton.disabled = false;
    startButton.querySelector("span").textContent = "Start Random Chat";
    chatStatus.textContent = "Not connected";
    closeChatUI();
});

// ---------- Matched ----------
socket.on("matched", () => {
    openChatUI();
    chatStatus.textContent = "Connected to a stranger";
    chatMessages.innerHTML = `<div class="system-message">You are now connected. Say hi! 👋</div>`;

    setChatControls({ input: false, send: false, image: false, report: false });

    if (window.innerWidth > 768) {
        messageInput.focus();
    }

    startButton.disabled = false;
    startButton.querySelector("span").textContent = "Start Random Chat";
});

// ---------- Receive Message ----------
socket.on("receive-message", (data) => {
    addMessage(data.text, "stranger", data.time, data.id);
});

// ---------- Message Edited ----------
socket.on("message-edited", (data) => {
    updateMessageText(data.id, data.newText, true);
});

socket.on("message-edit-confirmed", (data) => {
    updateMessageText(data.id, data.newText, true);
});

// ---------- Message Unsent ----------
socket.on("message-unsent", (data) => {
    markMessageUnsent(data.id);
});

socket.on("message-unsend-confirmed", (data) => {
    markMessageUnsent(data.id);
});

// ---------- Stranger Disconnected ----------
socket.on("stranger-disconnected", () => {
    chatStatus.textContent = "Stranger disconnected";
    chatMessages.innerHTML += `<div class="system-message">The stranger has left. Tap "Next →" to find someone new.</div>`;
    setChatControls({ input: true, send: true, image: true, report: true });
});

// ---------- Send Message ----------
let sendCooldown = false;

function sendMessage() {
    if (sendCooldown) return;

    const text = messageInput.value.trim();
    if (!text || !socket.connected) return;

    const id = generateId("m");
    socket.emit("send-message", { id, text });
    addMessage(text, "me", new Date().toISOString(), id);
    messageInput.value = "";

    if (window.innerWidth > 768) messageInput.focus();

    sendCooldown = true;
    sendButton.disabled = true;
    setTimeout(() => {
        sendCooldown = false;
        if (!messageInput.disabled) sendButton.disabled = false;
    }, 450);
}

sendButton.addEventListener("click", sendMessage);
messageInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
        e.preventDefault();
        sendMessage();
    }
});

// ---------- Next Stranger ----------
nextButton.addEventListener("click", () => {
    if (!socket.connected) return;

    socket.emit("next-stranger", getPreferences());
    openChatUI();

    chatStatus.textContent = "Searching...";
    chatMessages.innerHTML = `<div class="system-message">Searching for a new stranger...</div>`;
    setChatControls({ input: true, send: true, image: true, report: true });
});

// ---------- Exit / Back ----------
if (exitChatBtn) {
    exitChatBtn.addEventListener("click", () => {
        socket.emit("leave-chat");
        closeChatUI();
        startButton.disabled = false;
        startButton.querySelector("span").textContent = "Start Random Chat";
    });
}

socket.on("left-chat", () => {
    closeChatUI();
});

// ---------- Typing Indicator ----------
let typingTimeout = null;

messageInput.addEventListener("input", () => {
    if (!socket.connected || messageInput.disabled) return;
    socket.emit("typing");
    clearTimeout(typingTimeout);
    typingTimeout = setTimeout(() => {}, 2000);
});

socket.on("stranger-typing", () => {
    if (messageInput.disabled) return;
    chatStatus.textContent = "Stranger is typing...";
    clearTimeout(window._typingReset);
    window._typingReset = setTimeout(() => {
        chatStatus.textContent = "Connected to a stranger";
    }, 1500);
});

// ---------- Report / Block ----------
if (reportButton) {
    reportButton.addEventListener("click", () => {
        if (messageInput.disabled) return;
        const confirmReport = confirm(
            "Do you want to report and block this stranger? You won't be matched with them again."
        );
        if (!confirmReport) return;
        socket.emit("report-stranger");
    });
}

socket.on("reported", () => {
    chatStatus.textContent = "Stranger blocked";
    chatMessages.innerHTML += `<div class="system-message">You reported and blocked this stranger. Tap "Next →" to continue.</div>`;
    setChatControls({ input: true, send: true, image: true, report: true });
});

// ---------- Rate Limited ----------
let lastRateLimitWarning = 0;

socket.on("rate-limited", (data) => {
    const now = Date.now();
    if (now - lastRateLimitWarning < 1500) return;
    lastRateLimitWarning = now;

    const msg = document.createElement("div");
    msg.className = "system-message";
    msg.textContent = "⚠ " + (data?.message || "Slow down!");
    chatMessages.appendChild(msg);
    chatMessages.scrollTop = chatMessages.scrollHeight;
});

// ---------- Image Sending ----------
const MAX_IMAGE_SIZE = 10 * 1024 * 1024; // 10MB raw file limit

// বড় ছবি স্বয়ংক্রিয়ভাবে ছোট ও কম্প্রেস করবে (GIF বাদে)
function compressImage(file, maxWidth = 1440, quality = 0.82) {
    return new Promise((resolve, reject) => {
        if (file.type === "image/gif") {
            // অ্যানিমেটেড GIF হলে কম্প্রেস না করে সরাসরি পাঠাবে
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new Error("Failed to read GIF"));
            reader.readAsDataURL(file);
            return;
        }

        const img = new Image();
        const objectUrl = URL.createObjectURL(file);

        img.onload = () => {
            URL.revokeObjectURL(objectUrl);

            let width = img.width;
            let height = img.height;

            if (width > maxWidth) {
                height = Math.round((height * maxWidth) / width);
                width = maxWidth;
            }

            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;

            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0, width, height);

            // PNG transparency বজায় রাখতে PNG ব্যবহার করবে, নাহলে JPEG
            const isPng = file.type === "image/png";
            const dataUrl = isPng
                ? canvas.toDataURL("image/png")
                : canvas.toDataURL("image/jpeg", quality);

            resolve(dataUrl);
        };

        img.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            reject(new Error("Invalid image file"));
        };

        img.src = objectUrl;
    });
}

if (imageButton && imageInput) {
    imageButton.addEventListener("click", () => {
        if (!socket.connected || messageInput.disabled) return;
        imageInput.click();
    });

    imageInput.addEventListener("change", async () => {
        const file = imageInput.files[0];
        imageInput.value = "";
        if (!file) return;

        if (!file.type.startsWith("image/")) {
            alert("Only image files are allowed.");
            return;
        }

        if (file.size > MAX_IMAGE_SIZE) {
            alert("Image is too large. Maximum size is 10MB.");
            return;
        }

        try {
            // ১MB-এর বেশি হলে বা বড় রেজোলিউশন হলে কম্প্রেস করবে, ছোট হলে সরাসরি পাঠাবে
            let dataUrl;
            if (file.size > 1024 * 1024 || file.type === "image/gif") {
                dataUrl = await compressImage(file);
            } else {
                dataUrl = await new Promise((resolve, reject) => {
                    const reader = new FileReader();
                    reader.onload = () => resolve(reader.result);
                    reader.onerror = () => reject(new Error("Failed to read image"));
                    reader.readAsDataURL(file);
                });
            }

            if (typeof dataUrl !== "string") return;

            const id = generateId("img");
            socket.emit("send-image", { id, dataUrl });
            addImageMessage(dataUrl, "me", new Date().toISOString(), id);
        } catch (err) {
            console.error(err);
            alert("Failed to process image. Please try another image.");
        }
    });
}

socket.on("receive-image", (data) => {
    if (!data || typeof data.dataUrl !== "string") return;
    addImageMessage(data.dataUrl, "stranger", data.time, data.id);
});

// ---------- Message DOM Helpers ----------
function createMessageWrapper(type, id) {
    const wrapper = document.createElement("div");
    wrapper.className = "msg-wrapper " + type;
    if (id) wrapper.dataset.id = id;
    return wrapper;
}

function attachMessageActions(wrapper, id, type, isImage = false) {
    if (type !== "me" || !id) return;

    const actions = document.createElement("div");
    actions.className = "msg-actions";

    if (!isImage) {
        const editBtn = document.createElement("button");
        editBtn.className = "msg-action-btn";
        editBtn.textContent = "✏️ Edit";
        editBtn.addEventListener("click", () => openEditModal(id));
        actions.appendChild(editBtn);
    }

    const unsendBtn = document.createElement("button");
    unsendBtn.className = "msg-action-btn";
    unsendBtn.textContent = "🗑️ Unsend";
    unsendBtn.addEventListener("click", () => {
        if (!confirm("Unsend this message?")) return;
        socket.emit("unsend-message", { id });
        markMessageUnsent(id);
    });
    actions.appendChild(unsendBtn);

    wrapper.appendChild(actions);
}

function addMessage(text, type, time, id) {
    const wrapper = createMessageWrapper(type, id);

    const bubble = document.createElement("div");
    bubble.className = "chat-message";
    bubble.dataset.text = text;

    const content = document.createElement("span");
    content.className = "msg-text";
    content.textContent = text;
    bubble.appendChild(content);

    const span = document.createElement("span");
    span.className = "message-time";
    const date = time ? new Date(time) : new Date();
    span.textContent = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    bubble.appendChild(span);

    wrapper.appendChild(bubble);
    attachMessageActions(wrapper, id, type, false);

    chatMessages.appendChild(wrapper);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

function addImageMessage(dataUrl, type, time, id) {
    const wrapper = createMessageWrapper(type, id);

    const bubble = document.createElement("div");
    bubble.className = "chat-message";

    const img = document.createElement("img");
    img.src = dataUrl;
    img.alt = "Shared image";
    img.loading = "lazy";
    img.title = "Tap to view full size";
    img.addEventListener("click", () => openLightbox(dataUrl));

    const span = document.createElement("span");
    span.className = "message-time";
    const date = time ? new Date(time) : new Date();
    span.textContent = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    bubble.appendChild(img);
    bubble.appendChild(span);

    wrapper.appendChild(bubble);
    attachMessageActions(wrapper, id, type, true);

    chatMessages.appendChild(wrapper);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

function findMessageWrapper(id) {
    return chatMessages.querySelector(`.msg-wrapper[data-id="${id}"]`);
}

function updateMessageText(id, newText, isEdited = true) {
    const wrapper = findMessageWrapper(id);
    if (!wrapper) return;

    const bubble = wrapper.querySelector(".chat-message");
    const textEl = wrapper.querySelector(".msg-text");

    if (bubble && textEl) {
        textEl.textContent = newText;
        bubble.dataset.text = newText;
        if (isEdited) bubble.classList.add("edited-tag");
    }
}

function markMessageUnsent(id) {
    const wrapper = findMessageWrapper(id);
    if (!wrapper) return;

    const bubble = wrapper.querySelector(".chat-message");
    if (!bubble) return;

    // remove existing actions so cannot edit/unsend twice
    const oldActions = wrapper.querySelector(".msg-actions");
    if (oldActions) oldActions.remove();

    const hasImage = !!bubble.querySelector("img");
    if (hasImage) {
        bubble.innerHTML = "";
    }

    let textEl = bubble.querySelector(".msg-text");
    if (!textEl) {
        textEl = document.createElement("span");
        textEl.className = "msg-text";
        bubble.prepend(textEl);
    }

    textEl.textContent = "This message was unsent";
    bubble.classList.add("unsent");
    bubble.classList.remove("edited-tag");
}

// ---------- Edit Modal Logic ----------
function openEditModal(id) {
    const wrapper = findMessageWrapper(id);
    if (!wrapper) return;

    const bubble = wrapper.querySelector(".chat-message");
    if (!bubble || bubble.classList.contains("unsent")) return;

    editingMessageId = id;
    editMessageInput.value = bubble.dataset.text || "";
    editModal.classList.add("active");
    editMessageInput.focus();
}

function closeEditModal() {
    editingMessageId = null;
    editModal.classList.remove("active");
}

cancelEditBtn.addEventListener("click", closeEditModal);

saveEditBtn.addEventListener("click", () => {
    const newText = editMessageInput.value.trim();
    if (!editingMessageId || !newText) return;

    socket.emit("edit-message", {
        id: editingMessageId,
        newText
    });

    closeEditModal();
});

editMessageInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
        e.preventDefault();
        saveEditBtn.click();
    }
    if (e.key === "Escape") closeEditModal();
});

// ---------- Lightbox ----------
function getImageExtension(dataUrl) {
    const match = dataUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,/);
    if (!match) return "png";
    const type = match[1].toLowerCase();
    if (type === "jpeg") return "jpg";
    if (type === "svg+xml") return "svg";
    return type;
}

function openLightbox(dataUrl) {
    if (!imageLightbox || !lightboxImage) return;
    lightboxImage.src = dataUrl;

    if (downloadImageBtn) {
        const ext = getImageExtension(dataUrl);
        downloadImageBtn.href = dataUrl;
        downloadImageBtn.download = `twostangers-image-${Date.now()}.${ext}`;
    }

    imageLightbox.classList.add("active");
    document.body.style.overflow = "hidden";
}

function closeLightbox() {
    if (!imageLightbox) return;
    imageLightbox.classList.remove("active");
    lightboxImage.src = "";
    document.body.style.overflow = "";
}

if (closeLightboxBtn) closeLightboxBtn.addEventListener("click", closeLightbox);

if (imageLightbox) {
    imageLightbox.addEventListener("click", (e) => {
        if (e.target === imageLightbox) closeLightbox();
    });
}

document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && imageLightbox?.classList.contains("active")) {
        closeLightbox();
    }
});

// ---------- Populate All Countries ----------
const countrySelect = document.getElementById("country");

const COUNTRY_DATA = "AD:Andorra;AE:United Arab Emirates;AF:Afghanistan;AG:Antigua and Barbuda;AI:Anguilla;AL:Albania;AM:Armenia;AO:Angola;AQ:Antarctica;AR:Argentina;AS:American Samoa;AT:Austria;AU:Australia;AW:Aruba;AX:Åland Islands;AZ:Azerbaijan;BA:Bosnia and Herzegovina;BB:Barbados;BD:Bangladesh;BE:Belgium;BF:Burkina Faso;BG:Bulgaria;BH:Bahrain;BI:Burundi;BJ:Benin;BL:Saint Barthélemy;BM:Bermuda;BN:Brunei;BQ:Caribbean Netherlands;BR:Brazil;BS:Bahamas;BT:Bhutan;BV:Bouvet Island;BW:Botswana;BY:Belarus;BZ:Belize;CA:Canada;CC:Cocos Islands;CD:DR Congo;CF:Central African Republic;CG:Congo;CH:Switzerland;CI:Côte d'Ivoire;CK:Cook Islands;CL:Chile;CM:Cameroon;CN:China;CO:Colombia;CR:Costa Rica;CU:Cuba;CV:Cape Verde;CW:Curaçao;CX:Christmas Island;CY:Cyprus;CZ:Czech Republic;DE:Germany;DJ:Djibouti;DK:Denmark;DM:Dominica;DO:Dominican Republic;DZ:Algeria;EC:Ecuador;EE:Estonia;EG:Egypt;EH:Western Sahara;ER:Eritrea;ES:Spain;ET:Ethiopia;FI:Finland;FJ:Fiji;FK:Falkland Islands;FM:Micronesia;FO:Faroe Islands;FR:France;GA:Gabon;GB:United Kingdom;GD:Grenada;GE:Georgia;GF:French Guiana;GG:Guernsey;GH:Ghana;GI:Gibraltar;GL:Greenland;GM:Gambia;GN:Guinea;GP:Guadeloupe;GQ:Equatorial Guinea;GR:Greece;GS:South Georgia;GT:Guatemala;GU:Guam;GW:Guinea-Bissau;GY:Guyana;HK:Hong Kong;HM:Heard Island;HN:Honduras;HR:Croatia;HT:Haiti;HU:Hungary;ID:Indonesia;IE:Ireland;IL:Israel;IM:Isle of Man;IN:India;IO:British Indian Ocean Territory;IQ:Iraq;IR:Iran;IS:Iceland;IT:Italy;JE:Jersey;JM:Jamaica;JO:Jordan;JP:Japan;KE:Kenya;KG:Kyrgyzstan;KH:Cambodia;KI:Kiribati;KM:Comoros;KN:Saint Kitts and Nevis;KP:North Korea;KR:South Korea;KW:Kuwait;KY:Cayman Islands;KZ:Kazakhstan;LA:Laos;LB:Lebanon;LC:Saint Lucia;LI:Liechtenstein;LK:Sri Lanka;LR:Liberia;LS:Lesotho;LT:Lithuania;LU:Luxembourg;LV:Latvia;LY:Libya;MA:Morocco;MC:Monaco;MD:Moldova;ME:Montenegro;MF:Saint Martin;MG:Madagascar;MH:Marshall Islands;MK:North Macedonia;ML:Mali;MM:Myanmar;MN:Mongolia;MO:Macao;MP:Northern Mariana Islands;MQ:Martinique;MR:Mauritania;MS:Montserrat;MT:Malta;MU:Mauritius;MV:Maldives;MW:Malawi;MX:Mexico;MY:Malaysia;MZ:Mozambique;NA:Namibia;NC:New Caledonia;NE:Niger;NF:Norfolk Island;NG:Nigeria;NI:Nicaragua;NL:Netherlands;NO:Norway;NP:Nepal;NR:Nauru;NU:Niue;NZ:New Zealand;OM:Oman;PA:Panama;PE:Peru;PF:French Polynesia;PG:Papua New Guinea;PH:Philippines;PK:Pakistan;PL:Poland;PM:Saint Pierre and Miquelon;PN:Pitcairn Islands;PR:Puerto Rico;PS:Palestine;PT:Portugal;PW:Palau;PY:Paraguay;QA:Qatar;RE:Réunion;RO:Romania;RS:Serbia;RU:Russia;RW:Rwanda;SA:Saudi Arabia;SB:Solomon Islands;SC:Seychelles;SD:Sudan;SE:Sweden;SG:Singapore;SH:Saint Helena;SI:Slovenia;SJ:Svalbard and Jan Mayen;SK:Slovakia;SL:Sierra Leone;SM:San Marino;SN:Senegal;SO:Somalia;SR:Suriname;SS:South Sudan;ST:São Tomé and Príncipe;SV:El Salvador;SX:Sint Maarten;SY:Syria;SZ:Eswatini;TC:Turks and Caicos Islands;TD:Chad;TF:French Southern Territories;TG:Togo;TH:Thailand;TJ:Tajikistan;TK:Tokelau;TL:Timor-Leste;TM:Turkmenistan;TN:Tunisia;TO:Tonga;TR:Turkey;TT:Trinidad and Tobago;TV:Tuvalu;TW:Taiwan;TZ:Tanzania;UA:Ukraine;UG:Uganda;UM:U.S. Minor Outlying Islands;US:United States;UY:Uruguay;UZ:Uzbekistan;VA:Vatican City;VC:Saint Vincent and the Grenadines;VE:Venezuela;VG:British Virgin Islands;VI:U.S. Virgin Islands;VN:Vietnam;VU:Vanuatu;WF:Wallis and Futuna;WS:Samoa;YE:Yemen;YT:Mayotte;ZA:South Africa;ZM:Zambia;ZW:Zimbabwe";

function flagFromCode(code) {
    return code.replace(/./g, (ch) =>
        String.fromCodePoint(127397 + ch.charCodeAt(0))
    );
}

function populateCountries() {
    if (!countrySelect) return;

    const countries = COUNTRY_DATA.split(";").map((entry) => {
        const idx = entry.indexOf(":");
        return { code: entry.slice(0, idx), name: entry.slice(idx + 1) };
    }).filter((c) => c.code && c.name);

    countries.sort((a, b) => a.name.localeCompare(b.name));

    countrySelect.innerHTML = `<option value="any">🌍 Any Country</option>`;

    countries.forEach(({ code, name }) => {
        const option = document.createElement("option");
        option.value = code;
        option.textContent = `${flagFromCode(code)} ${name}`;
        countrySelect.appendChild(option);
    });
}

populateCountries();