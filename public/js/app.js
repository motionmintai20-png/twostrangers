// TwoStangers Frontend

const socket = io();

// ---------- Theme Toggle ----------
const themeToggle = document.getElementById("themeToggle");
let lightMode = false;

themeToggle.addEventListener("click", () => {
    lightMode = !lightMode;
    document.body.classList.toggle("light-mode", lightMode);
    themeToggle.textContent = lightMode ? "☀" : "☾";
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

// Lightbox elements
const imageLightbox    = document.getElementById("imageLightbox");
const lightboxImage    = document.getElementById("lightboxImage");
const closeLightboxBtn = document.getElementById("closeLightboxBtn");
const downloadImageBtn = document.getElementById("downloadImageBtn");

// ---------- Online Count ----------
socket.on("online-count", (count) => {
    document.getElementById("onlineCount").textContent = count;
});

socket.on("connect", () => console.log("Connected to TwoStangers Server"));
socket.on("disconnect", () => console.log("Disconnected from server"));

// ---------- Start Chat ----------
startButton.addEventListener("click", () => {
    const country  = document.getElementById("country").value;
    const gender   = document.getElementById("gender").value;
    const myGender = document.getElementById("myGender").value;
    const interest = document.getElementById("interest").value;

    if (!socket.connected) {
        alert("Server connection unavailable. Please try again.");
        return;
    }

    socket.emit("find-stranger", { country, gender, myGender, interest });
    startButton.disabled = true;
    startButton.querySelector("span").textContent = "Searching...";
});

// ---------- Searching ----------
socket.on("searching", () => {
    startButton.querySelector("span").textContent = "Finding Stranger...";
    chatSection.style.display = "block";
    chatSection.scrollIntoView({ behavior: "smooth" });
    chatStatus.textContent = "Searching for a stranger...";
    chatMessages.innerHTML = `<div class="system-message">Searching for a stranger...</div>`;
    messageInput.disabled = true;
    sendButton.disabled = true;
});

// ---------- Search Error (rate limit / others) ----------
socket.on("search-error", (message) => {
    alert(message || "Could not search right now.");
    startButton.disabled = false;
    startButton.querySelector("span").textContent = "Start Random Chat";
    chatStatus.textContent = "Not connected";
});

// ---------- Matched ----------
socket.on("matched", () => {
    chatSection.style.display = "block";
    chatStatus.textContent = "Connected to a stranger";
    chatMessages.innerHTML = `<div class="system-message">You are now connected. Say hi! 👋</div>`;
    messageInput.disabled = false;
    sendButton.disabled = false;
    messageInput.focus();

    startButton.disabled = false;
    startButton.querySelector("span").textContent = "Start Random Chat";
});

// ---------- Receive Message ----------
socket.on("receive-message", (data) => {
    addMessage(data.text, "stranger", data.time);
});

// ---------- Stranger Disconnected ----------
socket.on("stranger-disconnected", () => {
    chatStatus.textContent = "Stranger disconnected";
    chatMessages.innerHTML += `<div class="system-message">The stranger has left. Click "Next Stranger" to find someone new.</div>`;
    messageInput.disabled = true;
    sendButton.disabled = true;
});

// ---------- Send Message (with client cooldown) ----------
let sendCooldown = false;

function sendMessage() {
    if (sendCooldown) return;

    const text = messageInput.value.trim();
    if (!text || !socket.connected) return;

    socket.emit("send-message", text);
    addMessage(text, "me");
    messageInput.value = "";
    messageInput.focus();

    sendCooldown = true;
    sendButton.disabled = true;
    setTimeout(() => {
        sendCooldown = false;
        if (!messageInput.disabled) {
            sendButton.disabled = false;
        }
    }, 500);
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
    const country  = document.getElementById("country").value;
    const gender   = document.getElementById("gender").value;
    const myGender = document.getElementById("myGender").value;
    const interest = document.getElementById("interest").value;

    socket.emit("next-stranger", { country, gender, myGender, interest });
    chatStatus.textContent = "Searching...";
    chatMessages.innerHTML = `<div class="system-message">Searching for a new stranger...</div>`;
    messageInput.disabled = true;
    sendButton.disabled = true;
});

// ---------- Typing Indicator ----------
let typingTimeout = null;

messageInput.addEventListener("input", () => {
    if (!socket.connected || messageInput.disabled) return;

    socket.emit("typing");

    clearTimeout(typingTimeout);
    typingTimeout = setTimeout(() => {
        // idle
    }, 2000);
});

socket.on("stranger-typing", () => {
    chatStatus.textContent = "Stranger is typing...";
    clearTimeout(window._typingReset);
    window._typingReset = setTimeout(() => {
        chatStatus.textContent = "Connected to a stranger";
    }, 1500);
});

// ---------- Report / Block ----------
if (reportButton) {
    reportButton.addEventListener("click", () => {
        const confirmReport = confirm(
            "Do you want to report and block this stranger? You won't be matched with them again."
        );
        if (!confirmReport) return;
        socket.emit("report-stranger");
    });
}

socket.on("reported", () => {
    chatStatus.textContent = "Stranger blocked";
    chatMessages.innerHTML += `<div class="system-message">You reported and blocked this stranger. Click "Next Stranger" to continue.</div>`;
    messageInput.disabled = true;
    sendButton.disabled = true;
});

// ---------- Rate Limited (server) ----------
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
const MAX_IMAGE_SIZE = 2 * 1024 * 1024;

if (imageButton && imageInput) {
    imageButton.addEventListener("click", () => {
        if (!socket.connected || messageInput.disabled) return;
        imageInput.click();
    });

    imageInput.addEventListener("change", () => {
        const file = imageInput.files[0];
        imageInput.value = "";
        if (!file) return;

        if (!file.type.startsWith("image/")) {
            alert("Only image files are allowed.");
            return;
        }

        if (file.size > MAX_IMAGE_SIZE) {
            alert("Image is too large. Maximum size is 2MB.");
            return;
        }

        const reader = new FileReader();
        reader.onload = () => {
            const dataUrl = reader.result;
            if (typeof dataUrl !== "string") return;

            socket.emit("send-image", dataUrl);
            addImageMessage(dataUrl, "me", new Date().toISOString());
        };
        reader.onerror = () => alert("Failed to read image.");
        reader.readAsDataURL(file);
    });
}

socket.on("receive-image", (data) => {
    if (!data || typeof data.dataUrl !== "string") return;
    addImageMessage(data.dataUrl, "stranger", data.time);
});

// ---------- Add Image Message Helper ----------
function addImageMessage(dataUrl, type, time) {
    const div = document.createElement("div");
    div.className = "chat-message " + type;

    const img = document.createElement("img");
    img.src = dataUrl;
    img.alt = "Shared image";
    img.loading = "lazy";
    img.title = "Click to view full size";
    img.addEventListener("click", () => openLightbox(dataUrl));

    const span = document.createElement("span");
    span.className = "message-time";
    const date = time ? new Date(time) : new Date();
    span.textContent = date.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit"
    });

    div.appendChild(img);
    div.appendChild(span);
    chatMessages.appendChild(div);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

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

if (closeLightboxBtn) {
    closeLightboxBtn.addEventListener("click", closeLightbox);
}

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

// ---------- Add Message Helper ----------
function addMessage(text, type, time) {
    const div = document.createElement("div");
    div.className = "chat-message " + type;

    const p = document.createElement("div");
    p.textContent = text;

    const span = document.createElement("span");
    span.className = "message-time";
    const date = time ? new Date(time) : new Date();
    span.textContent = date.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit"
    });

    div.appendChild(p);
    div.appendChild(span);
    chatMessages.appendChild(div);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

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