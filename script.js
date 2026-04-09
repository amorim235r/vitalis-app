// CONFIGURAÇÕES DA API (Detecta se está local ou online)
const API_BASE_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1' 
    ? 'http://localhost:3000/api' 
    : '/api';

// Estado global local
let appState = null;
let currentUserId = null;
let currentUserEmail = null;

// Lógica de Autenticação
let authMode = 'login'; // 'login' ou 'register'

window.toggleAuthMode = function() {
    authMode = authMode === 'login' ? 'register' : 'login';
    const btn = document.getElementById('btn-login-submit');
    const toggle = document.querySelector('.auth-toggle');
    const erroDisplay = document.getElementById('auth-error-msg');
    
    erroDisplay.textContent = '';

    if (authMode === 'login') {
        btn.textContent = "Acessar Conta";
        toggle.textContent = "Não tem conta? Cadastre-se";
    } else {
        btn.textContent = "Criar Conta";
        toggle.textContent = "Já tem uma conta? Fazer Login";
    }
}

window.handleAuth = async function() {
    const email = document.getElementById('auth-email').value;
    const password = document.getElementById('auth-password').value;
    const erroDisplay = document.getElementById('auth-error-msg');
    
    erroDisplay.textContent = 'Carregando...';

    const endpoint = authMode === 'login' ? '/login' : '/register';

    try {
        const response = await fetch(`${API_BASE_URL}${endpoint}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });

        const data = await response.json();

        if(!response.ok) {
            throw new Error(data.error || 'Erro na autenticação');
        }

        if(authMode === 'login') {
            currentUserId = data.user.id;
            currentUserEmail = data.user.email;
        } else {
            currentUserId = data.userId;
            currentUserEmail = email;
        }
        
        erroDisplay.textContent = '';
        await carregarESincronizarDados();

    } catch (err) {
        erroDisplay.textContent = err.message;
    }
}

// Carrega os dados ou inicia em default caso o banco esteja vazio
async function carregarESincronizarDados() {
    try {
        const response = await fetch(`${API_BASE_URL}/data/${currentUserId}`);
        const data = await response.json();

        if (data.appState) {
            appState = data.appState;
            if(!appState.cigarettes) appState.cigarettes = { count: 0 };
            if(!appState.profile) appState.profile = { name: 'Usuário Aluno', weight: '', height: '', notifications: false, wakeTime: '08:00', sleepTime: '22:00' };
            if(typeof appState.profile.weight === 'undefined') appState.profile.weight = '';
            if(typeof appState.profile.height === 'undefined') appState.profile.height = '';
            if(typeof appState.profile.notifications === 'undefined') appState.profile.notifications = false;
            if(typeof appState.profile.wakeTime === 'undefined') appState.profile.wakeTime = '08:00';
            if(typeof appState.profile.sleepTime === 'undefined') appState.profile.sleepTime = '22:00';
            if(!appState.water.lastDrinkTimestamp) appState.water.lastDrinkTimestamp = null;
        } else {
            appState = criarEstadoDefault();
        }

        iniciarAplicacao();
    } catch (e) {
        console.error("Erro ao carregar dados", e);
        alert("Erro crítico: Servidor Banco de Dados não acessível.");
    }
}

async function syncComBanco() {
    if (!currentUserId || !appState) return;

    try {
        await fetch(`${API_BASE_URL}/sync`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: currentUserId, appState })
        });
    } catch (e) {
        console.error("Erro ao sincronizar", e);
    }
}

function criarEstadoDefault() {
    return {
        profile: { name: 'Usuário Aluno', weight: '', height: '', notifications: false, wakeTime: '08:00', sleepTime: '22:00' },
        reminders: [],
        water: { current: 0, goal: 2000, lastDrinkTimestamp: null },
        cigarettes: { count: 0 },
        medications: []
    };
}

function iniciarAplicacao() {
    // Esconde Login, Mostra Main App
    document.getElementById('login-screen').classList.add('hidden');
    document.getElementById('main-app').classList.remove('hidden');
    // Muda a prop de display do container direto para flex
    document.getElementById('main-app').style.display = 'flex';

    renderApp();
}

window.SairDaConta = function() { // Função nova que podemos plugar nas configs
    currentUserId = null;
    appState = null;
    document.getElementById('auth-password').value = '';
    document.getElementById('login-screen').classList.remove('hidden');
    document.getElementById('main-app').classList.add('hidden');
    document.getElementById('main-app').style.display = 'none';
    pageTitle.textContent = 'Lembretes';

    // Retsaura aba 1
    navItems.forEach(n => n.classList.remove('active'));
    navItems[0].classList.add('active');
    screens.forEach(s => s.classList.remove('active'));
    screens[0].classList.add('active');
}

// Interceptor de Salvar Estado
function saveState() {
    renderApp();
    syncComBanco();
}

// RESTO DA LÓGICA DO FRONT END PWA ================================
const navItems = document.querySelectorAll('.nav-item');
const screens = document.querySelectorAll('.screen');
const pageTitle = document.getElementById('page-title');

const titles = {
    'lembretes': 'Lembretes',
    'agua': 'Hidratação',
    'cigarros': 'Cigarros',
    'medicacoes': 'Medicações'
};

navItems.forEach(item => {
    item.addEventListener('click', () => {
        navItems.forEach(nav => nav.classList.remove('active'));
        item.classList.add('active');

        const targetId = item.getAttribute('data-target');
        screens.forEach(screen => {
            screen.classList.remove('active');
            if(screen.id === `screen-${targetId}`) {
                screen.classList.add('active');
            }
        });
        pageTitle.textContent = titles[targetId];
    });
});

function renderReminders() {
    const list = document.getElementById('reminders-list');
    list.innerHTML = '';
    
    let pending = 0;
    let completed = 0;

    appState.reminders.forEach(rem => {
        if(rem.completed) completed++;
        else pending++;

        const div = document.createElement('div');
        div.className = `task-item ${rem.completed ? 'completed' : ''}`;
        div.innerHTML = `
            <div class="task-checkbox" onclick="toggleReminder(${rem.id})">
                <i class="ph ph-check"></i>
            </div>
            <div class="task-content">
                <div class="task-text">${rem.text}</div>
                <div class="task-time">${rem.time}</div>
            </div>
            <button class="btn-delete" onclick="deleteReminder(${rem.id})">
                <i class="ph ph-trash"></i>
            </button>
        `;
        list.appendChild(div);
    });

    document.getElementById('pending-count').textContent = pending;
    document.getElementById('completed-count').textContent = completed;
}

window.toggleReminder = function(id) {
    const rem = appState.reminders.find(r => r.id === id);
    if(rem) {
        rem.completed = !rem.completed;
        saveState();
    }
}

window.deleteReminder = function(id) {
    appState.reminders = appState.reminders.filter(r => r.id !== id);
    saveState();
}

function renderWater() {
    const current = document.getElementById('water-current');
    const bar = document.getElementById('water-progress-bar');
    const goalDisplay = document.getElementById('water-goal-display');
    
    current.textContent = appState.water.current;
    if(goalDisplay) goalDisplay.textContent = `/ ${appState.water.goal} ml`;
    
    let percentage = appState.water.current / appState.water.goal;
    if(percentage > 1) percentage = 1;
    
    const offset = 283 - (283 * percentage);
    setTimeout(() => {
        bar.style.strokeDashoffset = offset;
    }, 50);
}

window.editWaterGoal = function() {
    const newGoalVal = prompt(`Sua meta atual é de ${appState.water.goal} ml.\nQual é a sua nova meta diária (em ml)?`);
    if(newGoalVal) {
        const goal = parseInt(newGoalVal);
        if(!isNaN(goal) && goal > 0) {
            appState.water.goal = goal;
            saveState();
        } else {
            alert("Valor inválido. Informe um número maior que zero.");
        }
    }
}

window.addCustomWater = function() {
    const input = document.getElementById('custom-water-amount');
    const amount = parseInt(input.value);
    
    if (isNaN(amount) || amount <= 0) {
        alert("Por favor, digite uma quantidade válida em ml.");
        return;
    }
    
    appState.water.current += amount;
    appState.water.lastDrinkTimestamp = new Date().getTime();
    input.value = '';
    saveState();
}

window.resetWater = function() {
    if(confirm("Deseja zerar sua hidratação de hoje?")) {
        appState.water.current = 0;
        appState.water.lastDrinkTimestamp = null;
        saveState();
    }
}

function renderMedications() {
    const list = document.getElementById('meds-list');
    list.innerHTML = '';

    appState.medications.forEach(med => {
        const div = document.createElement('div');
        div.className = `med-item ${med.taken ? 'taken' : ''}`;
        div.innerHTML = `
            <div class="med-header">
                <span class="med-name">${med.name}</span>
                <div style="display:flex; gap:8px; align-items:center;">
                    <span class="med-time">${med.time}</span>
                    <button class="btn-delete" onclick="deleteMed(${med.id})">
                        <i class="ph ph-x-circle"></i>
                    </button>
                </div>
            </div>
            <div class="med-dose">${med.dose}</div>
            <button class="med-btn" onclick="toggleMed(${med.id})">
                ${med.taken ? 'Desfazer' : 'Marcar como Tomado'}
            </button>
        `;
        list.appendChild(div);
    });
}

window.toggleMed = function(id) {
    const med = appState.medications.find(m => m.id === id);
    if(med) {
        med.taken = !med.taken;
        saveState();
    }
}

window.deleteMed = function(id) {
    appState.medications = appState.medications.filter(m => m.id !== id);
    saveState();
}

window.resetAppData = function() {
    if(confirm("Deseja desconectar sua conta ou limpar seus dados? (Ok para Limpar o Banco)")) {
        appState = criarEstadoDefault();
        saveState();
    }
}

// Modais
window.openModal = function(id) {
    document.getElementById(id).classList.add('active');
}

window.closeModal = function(id) {
    document.getElementById(id).classList.remove('active');
}

window.addReminderPrompt = function() {
    document.getElementById('rm-text').value = '';
    document.getElementById('rm-time').value = '';
    openModal('reminder-modal');
}

window.saveReminder = function() {
    const text = document.getElementById('rm-text').value.trim();
    let time = document.getElementById('rm-time').value;
    if(!text) return alert("Por favor insira o lembrete.");
    if(!time) time = "S/ Horário";

    appState.reminders.push({ id: Date.now(), text, time, completed: false });
    saveState();
    closeModal('reminder-modal');
}

window.addMedPrompt = function() {
    document.getElementById('med-name').value = '';
    document.getElementById('med-dose').value = '';
    document.getElementById('med-time').value = '';
    openModal('med-modal');
}

window.saveMed = function() {
    const name = document.getElementById('med-name').value.trim();
    const dose = document.getElementById('med-dose').value.trim();
    let time = document.getElementById('med-time').value;

    if(!name || !dose) return alert("Preencha nome e dosagem.");
    if(!time) time = "08:00";

    appState.medications.push({ id: Date.now(), name, dose, time, taken: false });
    saveState();
    closeModal('med-modal');
}

// --- LOGICA DE CIGARROS ---
function renderCigarettes() {
    const countDisplay = document.getElementById('cigarettes-count');
    if(countDisplay) countDisplay.textContent = appState.cigarettes.count;
}

window.addCigarette = function() {
    appState.cigarettes.count++;
    saveState();
}

window.undoCigarette = function() {
    if(appState.cigarettes.count > 0) {
        appState.cigarettes.count--;
        saveState();
    }
}

window.resetCigarettes = function() {
    if(confirm("Deseja zerar a contagem de cigarros de hoje?")) {
        appState.cigarettes.count = 0;
        saveState();
    }
}

// --- CONFIGURACOES SUPERIORES ---
window.openConfigScreen = function() {
    navItems.forEach(nav => nav.classList.remove('active'));
    screens.forEach(screen => screen.classList.remove('active'));
    document.getElementById('screen-config').classList.add('active');
    pageTitle.textContent = 'Ajustes';
}

window.editProfileName = function() {
    const newName = prompt(`Seu nome atual é "${appState.profile.name}".\nQual nome deseja usar?`);
    if(newName && newName.trim().length > 0) {
        appState.profile.name = newName.trim();
        saveState();
    }
}

function renderProfile() {
    const nameDisplay = document.getElementById('profile-name-display');
    if(nameDisplay && appState.profile) {
        nameDisplay.textContent = appState.profile.name;
    }
    
    // Fallbacks para elementos criados dinamicamente
    const wDisplay = document.getElementById('profile-weight-display');
    const hDisplay = document.getElementById('profile-height-display');
    const eDisplay = document.getElementById('current-email-display');
    
    if(wDisplay) wDisplay.textContent = appState.profile.weight ? `${appState.profile.weight} kg` : '-- kg';
    if(hDisplay) hDisplay.textContent = appState.profile.height ? `${appState.profile.height} m` : '-- m';
    if(eDisplay) eDisplay.textContent = currentUserEmail || '--';
    if(appState.profile && appState.profile.avatar) {
        const avatars = document.querySelectorAll('.avatar-large, .avatar-placeholder');
        avatars.forEach(el => {
            el.style.backgroundImage = `url(${appState.profile.avatar})`;
            el.style.backgroundSize = 'cover';
            el.style.backgroundPosition = 'center';
        });
    }
}

window.handleAvatarUpload = function(event) {
    const file = event.target.files[0];
    if(!file) return;

    const reader = new FileReader();
    reader.onload = function(e) {
        const img = new Image();
        img.onload = function() {
            const canvas = document.createElement('canvas');
            const MAX_SIZE = 250;
            let width = img.width;
            let height = img.height;

            if (width > height && width > MAX_SIZE) {
                height *= MAX_SIZE / width;
                width = MAX_SIZE;
            } else if (height > MAX_SIZE) {
                width *= MAX_SIZE / height;
                height = MAX_SIZE;
            }

            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, width, height);

            if(!appState.profile) appState.profile = {};
            appState.profile.avatar = canvas.toDataURL('image/jpeg', 0.85);
            
            saveState(); // includes renderApp -> renderProfile
        }
        img.src = e.target.result;
    }
    reader.readAsDataURL(file);
}

window.editWeight = function() {
    const w = prompt("Digite seu peso (ex: 70):", appState.profile.weight || "");
    if(w !== null) {
        appState.profile.weight = w.trim();
        saveState();
    }
}

window.editHeight = function() {
    const h = prompt("Digite sua altura (ex: 1.75):", appState.profile.height || "");
    if(h !== null) {
        appState.profile.height = h.trim();
        saveState();
    }
}

window.promptUpdateEmail = async function() {
    const newEmail = prompt(`Seu e-mail atual é ${currentUserEmail}.\nDigite o novo e-mail:`);
    if(!newEmail || newEmail.trim() === '' || newEmail === currentUserEmail) return;

    try {
        const response = await fetch(`${API_BASE_URL}/updateAccount`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: currentUserId, email: newEmail.trim() })
        });
        const data = await response.json();
        if(!response.ok) throw new Error(data.error);

        currentUserEmail = newEmail.trim();
        renderProfile();
        alert("E-mail atualizado com sucesso!");
    } catch(err) {
        alert("Erro: " + err.message);
    }
}

window.promptUpdatePassword = async function() {
    const newPass = prompt("Digite a nova senha para sua conta:");
    if(!newPass || newPass.trim() === '') return;

    try {
        const response = await fetch(`${API_BASE_URL}/updateAccount`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: currentUserId, password: newPass })
        });
        const data = await response.json();
        if(!response.ok) throw new Error(data.error);

        alert("Senha atualizada com sucesso!");
    } catch(err) {
        alert("Erro: " + err.message);
    }
}

function renderApp() {
    renderProfile();
    renderReminders();
    renderWater();
    renderCigarettes();
    renderMedications();

    const notifToggle = document.getElementById('notif-toggle');
    if(notifToggle && appState.profile) notifToggle.checked = appState.profile.notifications;

    const wakeInput = document.getElementById('routine-wake');
    if(wakeInput && appState.profile) wakeInput.value = appState.profile.wakeTime;

    const sleepInput = document.getElementById('routine-sleep');
    if(sleepInput && appState.profile) sleepInput.value = appState.profile.sleepTime;

    const testBtn = document.getElementById('notif-test-btn');
    if(testBtn) {
        testBtn.style.display = (appState.profile && appState.profile.notifications) ? 'flex' : 'none';
    }

    startNotificationEngine();
}

window.testNotification = function() {
    if(Notification.permission === 'granted') {
        enviarNotificacaoAgua(appState.water.goal - appState.water.current);
    } else {
        alert("As notificações não estão autorizadas no seu navegador.");
    }
}

window.toggleNotifications = function() {
    const toggle = document.getElementById('notif-toggle');
    if(toggle.checked) {
        Notification.requestPermission().then(perm => {
            if(perm === 'granted') {
                appState.profile.notifications = true;
                saveState();
                startNotificationEngine();
                alert("Notificações ativadas com sucesso!");
            } else {
                toggle.checked = false;
                appState.profile.notifications = false;
                saveState();
                alert("Permissão negada para notificações.");
            }
        });
    } else {
        appState.profile.notifications = false;
        saveState();
        if(notifIntervalId) clearInterval(notifIntervalId);
    }
}

window.updateRoutine = function() {
    const wake = document.getElementById('routine-wake').value;
    const sleep = document.getElementById('routine-sleep').value;
    if(wake) appState.profile.wakeTime = wake;
    if(sleep) appState.profile.sleepTime = sleep;
    saveState();
}

let notifIntervalId = null;
let notifiedIds = new Set(); // Rastreia IDs já notificados hoje
let lastDayChecked = null; // Ajuda a limpar o rastreio na virada do dia

function startNotificationEngine() {
    if(notifIntervalId) clearInterval(notifIntervalId);
    if(!appState || !appState.profile.notifications) return;

    // Verificação a cada 1 minuto para precisão de lembretes e remédios
    notifIntervalId = setInterval(unifiedNotificationCheck, 1000 * 60); 
    unifiedNotificationCheck(); // Roda uma vez imediato
}

function unifiedNotificationCheck() {
    if(!appState.profile.notifications || Notification.permission !== 'granted') return;

    const now = new Date();
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();
    const currentTime = currentHour.toString().padStart(2, '0') + ':' + currentMinute.toString().padStart(2, '0');
    
    // Limpa o rastreio de IDs se o dia mudou
    const currentDay = now.getDate();
    if (lastDayChecked && lastDayChecked !== currentDay) {
        notifiedIds.clear();
        console.log("Novo dia detectado, limpando IDs notificados.");
    }
    lastDayChecked = currentDay;

    console.log(`Checando notificações [${currentTime}]...`);

    // 1. Verificar Lembretes
    appState.reminders.forEach(rem => {
        if (rem.time === currentTime && !rem.completed && !notifiedIds.has(`rem-${rem.id}`)) {
            showAppNotification("Lembrete importante! 📝", rem.text);
            notifiedIds.add(`rem-${rem.id}`);
        }
    });

    // 2. Verificar Medicações
    appState.medications.forEach(med => {
        if (med.time === currentTime && !med.taken && !notifiedIds.has(`med-${med.id}`)) {
            showAppNotification("Hora do remédio! 💊", `${med.name} - ${med.dose}`);
            notifiedIds.add(`med-${med.id}`);
        }
    });

    // 3. Verificar Água (lógica baseada em intervalo)
    checkWaterNotification();
}

function checkWaterNotification() {
    if(!appState.profile.notifications || Notification.permission !== 'granted') return;
    
    if (appState.water.current >= appState.water.goal) return;

    const now = new Date();
    const currentMins = now.getHours() * 60 + now.getMinutes();

    let wakeTime = appState.profile.wakeTime || '08:00';
    let sleepTime = appState.profile.sleepTime || '22:00';
    
    const wakeMins = parseInt(wakeTime.split(':')[0]) * 60 + parseInt(wakeTime.split(':')[1]);
    const sleepMins = parseInt(sleepTime.split(':')[0]) * 60 + parseInt(sleepTime.split(':')[1]);

    let isAwake = false;
    if (sleepMins > wakeMins) {
        isAwake = currentMins >= wakeMins && currentMins <= sleepMins;
    } else {
        isAwake = currentMins >= wakeMins || currentMins <= sleepMins;
    }

    if(!isAwake) return;

    let timeRemaining = sleepMins - currentMins;
    if(timeRemaining < 0) timeRemaining += 24 * 60;

    const remainingMl = appState.water.goal - appState.water.current;
    if(remainingMl <= 0) return;
    
    const remainingGlasses = Math.ceil(remainingMl / 250);

    // Calcula a cada quantos minutos precisa beber para fechar a meta a tempo de dormir
    let intervalMins = timeRemaining / remainingGlasses;
    if (intervalMins < 30) intervalMins = 30; // Evita spam (cap mínimo 30 min)

    const lastDrinkTime = appState.water.lastDrinkTimestamp || (now.getTime() - (intervalMins * 60000));
    const minsSinceLastDrink = (now.getTime() - lastDrinkTime) / (1000 * 60);

    // Se já tivermos esperado o intervalo planejado, disparamos
    if(minsSinceLastDrink >= intervalMins) {
        enviarNotificacaoAgua(remainingMl);
        appState.water.lastDrinkTimestamp = now.getTime(); // Reset para agendar a próxima depois de 'intervalMins' novamente
        saveState();
    }
}

function showAppNotification(title, body) {
    const options = {
        body: body,
        icon: './icon.svg',
        badge: './icon.svg',
        vibrate: [200, 100, 200]
    };

    if (Notification.permission === 'granted') {
        if (navigator.serviceWorker && navigator.serviceWorker.controller) {
            navigator.serviceWorker.ready.then(reg => reg.showNotification(title, options));
        } else {
            new Notification(title, options);
        }
    }
}

function enviarNotificacaoAgua(remainingMl) {
    const body = remainingMl > 0 ? `Faltam ${remainingMl}ml para sua meta hoje.` : "Você já bateu sua meta, mas um gole extra sempre ajuda!";
    showAppNotification("Hora de se hidratar! 💧", body);
}

// Adicionando um Botão de Sair nas configuracoes dinamicamente
document.addEventListener('DOMContentLoaded', () => {
    const settingsGroup = document.querySelector('.settings-group');
    if(settingsGroup) {
        settingsGroup.innerHTML += `
        <div class="setting-item" onclick="SairDaConta()">
            <div class="setting-info text-danger">
                <i class="ph ph-sign-out"></i>
                <span>Sair da Conta (Logout)</span>
            </div>
        </div>`;
    }
});

// Registro do Service Worker para PWA e Notificações
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js')
            .then(reg => console.log('Service Worker registrado!', reg))
            .catch(err => console.error('Falha ao registrar Service Worker', err));
    });
}
