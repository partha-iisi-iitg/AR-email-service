const API_BASE = '/api/admin';
/**
 * Automation Mailer: Ph.D. Examiner Management Suite
 * Developed by: Partha Choudhury
 * Email: contact [at] partha51613.com
 * (c) 2026 Academic Research | IITG
 */

let allStudents = [];
let filteredStudents = [];
let currentPage = 1;
let activeStudentForModal = null;
let activeReportData = null;
let pageSize = 10;
let systemRequirements = { indian: 1, foreign: 1 };
let sortColumn = 'name';
let sortOrder = 'asc';
let currentDashboardTab = 'all';
let activeEditStudentId = null;
let studentsData = {};

function loadTinyMCE() {
    return new Promise((resolve) => {
        if (typeof tinymce !== 'undefined' || document.getElementById('tinymce-script')) {
            resolve();
            return;
        }
        const script = document.createElement('script');
        script.id = 'tinymce-script';
        script.src = '/tinymce/js/tinymce/tinymce.min.js';
        script.onload = resolve;
        script.onerror = resolve; // Graceful degradation
        document.head.appendChild(script);
    });
}

function initTinyMCE(selector) {
    loadTinyMCE().then(() => {
        if (typeof tinymce === 'undefined') return;
        var id = selector.replace('#', '');
        if (tinymce.get(id)) return; // already healthy, skip

        tinymce.init({
            selector: selector,
            license_key: 'gpl',
            base_url: '/tinymce/js/tinymce',
            suffix: '.min',
            plugins: 'charmap link lists',
            toolbar: 'undo redo | bold italic | charmap | numlist bullist',
            toolbar_mode: 'wrap',
            height: 180,
            menubar: false,
            skin: 'oxide-dark',
            content_css: 'dark',
            inline: false,
            setup: function (editor) {
                editor.on('change input', function () {
                    editor.save(); // sync to textarea on every keystroke
                });
            }
        });
    });
}

function setDashboardTab(tab) {
    currentDashboardTab = tab;

    // Update active UI
    document.querySelectorAll('.view-toggle .toggle-btn').forEach(btn => {
        btn.classList.toggle('active', btn.id === `tab-${tab}`);
    });

    applyFilters();
}

function applyFilters() {
    const searchInput = document.getElementById('studentSearch');
    const term = searchInput ? searchInput.value.toLowerCase() : '';

    filteredStudents = allStudents.filter(s => {
        // Search filter
        const matchesSearch = s.name.toLowerCase().includes(term) ||
            s.roll_no.toLowerCase().includes(term) ||
            s.department.toLowerCase().includes(term);

        if (!matchesSearch) return false;

        // Tab filter
        const indianAcks = s.examiners.filter(ex => ex.is_indian && ex.status === 'submitted').length;
        const foreignAcks = s.examiners.filter(ex => !ex.is_indian && ex.status === 'submitted').length;
        const isComplete = (indianAcks >= systemRequirements.indian) && (foreignAcks >= systemRequirements.foreign);

        if (currentDashboardTab === 'pending') return !isComplete;
        if (currentDashboardTab === 'completed') return isComplete;
        return true;
    });

    // Re-run sorting on the filtered set
    const column = sortColumn;
    const order = sortOrder;
    filteredStudents.sort((a, b) => {
        let valA = a[column];
        let valB = b[column];
        if (column === 'indian' || column === 'foreign') {
            valA = a.examiners.filter(ex => (column === 'indian' ? ex.is_indian : !ex.is_indian) && ex.status === 'acknowledged').length;
            valB = b.examiners.filter(ex => (column === 'indian' ? ex.is_indian : !ex.is_indian) && ex.status === 'acknowledged').length;
        }
        if (valA < valB) return order === 'asc' ? -1 : 1;
        if (valA > valB) return order === 'asc' ? 1 : -1;
        return 0;
    });

    updateDashboardStats();
    currentPage = 1;
    renderTablePage();
}

async function updateDashboardStats() {
    // This fills the stats cards (Total, Active, Confirmed) BASED on the filtered set
    const totalEl = document.getElementById('statTotalStudents');
    const activeEl = document.getElementById('statActive');
    const ackEl = document.getElementById('statAcknowledged');

    if (totalEl) totalEl.innerText = filteredStudents.length;

    let totalActiveReminders = 0;
    let totalConfirmed = 0;

    filteredStudents.forEach(s => {
        totalActiveReminders += s.examiners.filter(ex => ex.status === 'active').length;
        totalConfirmed += s.examiners.filter(ex => ex.status === 'acknowledged').length;
    });

    if (activeEl) activeEl.innerText = totalActiveReminders;
    if (ackEl) ackEl.innerText = totalConfirmed;

    // Also update tab badges (mini counts)
    const pendingCount = allStudents.filter(s => {
        const iA = s.examiners.filter(ex => ex.is_indian && ex.status === 'submitted').length;
        const fA = s.examiners.filter(ex => !ex.is_indian && ex.status === 'submitted').length;
        return !((iA >= systemRequirements.indian) && (fA >= systemRequirements.foreign));
    }).length;

    const completedCount = allStudents.length - pendingCount;

    if (document.getElementById('count-pending')) document.getElementById('count-pending').innerText = pendingCount;
    if (document.getElementById('count-completed')) document.getElementById('count-completed').innerText = completedCount;
}

function sortData(column) {
    if (sortColumn === column) {
        sortOrder = sortOrder === 'asc' ? 'desc' : 'asc';
    } else {
        sortColumn = column;
        sortOrder = 'asc';
    }

    filteredStudents.sort((a, b) => {
        let valA = a[column];
        let valB = b[column];

        // Handle nested or complex values if needed
        if (column === 'indian' || column === 'foreign') {
            // Count submissions for sorting (primary) and acceptances (secondary)
            const getScore = (exs) => (exs.filter(ex => (column === 'indian' ? ex.is_indian : !ex.is_indian) && ex.status === 'submitted').length * 10) +
                (exs.filter(ex => (column === 'indian' ? ex.is_indian : !ex.is_indian) && ex.status === 'acknowledged').length);
            valA = getScore(a.examiners);
            valB = getScore(b.examiners);
        }

        if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
        if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
        return 0;
    });

    updateSortIcons();
    renderTablePage();
}

function updateSortIcons() {
    document.querySelectorAll('th[data-sort]').forEach(th => {
        const icon = th.querySelector('i.sort-icon');
        if (icon) {
            if (th.dataset.sort === sortColumn) {
                icon.className = `fas fa-sort-${sortOrder === 'asc' ? 'up' : 'down'} sort-icon active`;
            } else {
                icon.className = 'fas fa-sort sort-icon';
            }
        }
    });
}

document.addEventListener('DOMContentLoaded', () => {
    const page = document.body.dataset.page || 'dashboard';
    injectGlobalModals();
    renderSidebar(page);
    updateNotificationBadge();

    // Auth Check: If on a protected page, verify we can reach the stats or similar
    if (page !== 'login') {
        fetch(`${API_BASE}/stats`).then(res => {
            if (res.status === 401) window.location.href = 'login.html';
        });
    }

    if (page === 'dashboard') {
        loadStats();
        loadStudents();

        // Add search listener
        const searchInput = document.getElementById('studentSearch');
        if (searchInput) {
            searchInput.addEventListener('input', () => {
                applyFilters();
            });
        }
    }

    startClock();
    pollSidebarHeartbeat();
    setInterval(pollSidebarHeartbeat, 30000); // 30s is perfectly lightweight
});

async function pollSidebarHeartbeat() {
    const dot = document.getElementById('sidebarHeartbeatDot');
    const text = document.getElementById('sidebarHeartbeatText');
    if (!dot || !text) return;

    try {
        const res = await fetch(`${API_BASE}/heartbeat`);
        if (res.ok) {
            dot.className = 'status-dot online';
            text.innerText = 'Server: Online';
        } else {
            const data = await res.json();
            throw new Error(data.detail || 'Service Error');
        }
    } catch (e) {
        dot.className = 'status-dot offline';
        text.innerText = e.message.includes('Failed to fetch') ? 'Server: Offline' : e.message;
    }
}


function startClock() {
    const dateEl = document.getElementById('currentDate');
    if (!dateEl) return;
    
    const update = () => {
        const now = new Date();
        const dateStr = now.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
        const timeStr = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
        dateEl.innerHTML = `<i class="far fa-calendar-alt"></i> ${dateStr} &nbsp; <i class="far fa-clock"></i> ${timeStr}`;
    };
    
    update();
    setInterval(update, 1000);
}

function renderSidebar(activePage) {
    const container = document.getElementById('sidebarNav');
    if (!container) return;

    // Call for critical alerts on every sidebar render
    fetchCriticalAlerts();

    container.innerHTML = `
        <nav>
            <style>
                @keyframes slideDown { from { transform: translateY(-100%); } to { transform: translateY(0); } }
                @keyframes pulse-icon { 0% { transform: scale(1); opacity: 1; } 50% { transform: scale(1.3); opacity: 0.7; } 100% { transform: scale(1); opacity: 1; } }
            </style>
            <ul>
                <li><a href="index.html" class="${activePage === 'dashboard' ? 'active' : ''}"><i class="fas fa-home"></i>&nbsp; Dashboard</a></li>
                <li><a href="examiners.html" class="${activePage === 'examiners' ? 'active' : ''}"><i class="fas fa-users"></i>&nbsp; Examiners</a></li>
                <li>
                    <a href="notifications.html" class="${activePage === 'notifications' ? 'active' : ''}" style="display:flex; justify-content:space-between; align-items:center">
                        <span><i class="fas fa-bell"></i>&nbsp; Notifications</span>
                        <span id="navBadge" class="badge" style="background:#e11d48; padding:2px 8px; border-radius:10px; font-size:0.7rem; display:none">0</span>
                    </a>
                </li>

                <li>
                    <details class="nav-details" ${['students', 'dashboard'].includes(activePage) ? 'open' : ''}>
                        <summary style="display:flex; justify-content:space-between; align-items:center">
                            <span><i class="fas fa-user-graduate"></i>&nbsp; Manage Students</span>
                            <i class="fas fa-chevron-right chevron-icon"></i>
                        </summary>
                        <ul class="sub-nav">
                            <li><a href="#" onclick="showModal('addStudentModal')"><i class="fas fa-plus-circle"></i> Add Student</a></li>
                            <li><a href="students.html" class="${activePage === 'students' ? 'active' : ''}"><i class="fas fa-users-cog"></i> View Students</a></li>
                            <li><a href="#" onclick="showModal('uploadModal')"><i class="fas fa-file-upload"></i> Upload Excel</a></li>
                        </ul>
                    </details>
                </li>
                <li><a href="accounts.html" class="${activePage === 'accounts' ? 'active' : ''}"><i class="fas fa-envelope-open-text"></i>&nbsp; Email Accounts</a></li>
            </ul>
            <ul class="nav-bottom">
                <li><a href="server_status.html" class="${activePage === 'server_status' ? 'active' : ''}"><i class="fas fa-microchip"></i>&nbsp; Server Status</a></li>
                <li><a href="faq.html" class="${activePage === 'faq' ? 'active' : ''}"><i class="fas fa-question-circle"></i>&nbsp; FAQ / Help</a></li>
                <li>
                    <a href="#" onclick="logoutUser()" style="color:var(--danger)">
                        <span><i class="fas fa-sign-out-alt"></i>&nbsp; Logout</span>
                    </a>
                </li>
            </ul>
            <div style="margin-top: 1.5rem; padding: 0.75rem 1rem; background: rgba(255,255,255,0.02); border-radius: 8px; display: flex; align-items: center; gap: 10px; font-size: 0.75rem; color: var(--text-muted);">
                <div id="sidebarHeartbeatDot" class="status-dot"></div>
                <span id="sidebarHeartbeatText">Checking System...</span>
            </div>
            <div style="margin-top: auto; padding: 1.5rem 1rem 0; font-size: 0.65rem; color: var(--text-muted); opacity: 0.7; letter-spacing: 0.3px;">
                Developed with ❤️ by <br>
                <span style="color: var(--primary); font-weight: 700;">Academic Research</span>
            </div>
        </nav>
    `;
}

async function logoutUser() {
    const isConfirmed = await showConfirm("Logout Confirmation", "Are you sure you want to end your administrative session?", false);
    if (!isConfirmed) return;
    await fetch(`${API_BASE}/logout`, { method: 'POST' });
    window.location.href = 'login.html';
}

async function updateNotificationBadge() {
    try {
        const res = await fetch(`${API_BASE}/notifications`);
        const data = await res.json();
        const badge = document.getElementById('navBadge');
        if (badge) {
            const count = data.total || 0;
            if (count > 0) {
                badge.innerText = count;
                badge.style.display = 'inline-block';
            } else {
                badge.style.display = 'none';
            }
        }
    } catch (e) {
        console.error("Failed to update badge", e);
    }
}

async function fetchCriticalAlerts() {
    try {
        const res = await fetch(`${API_BASE}/notifications?type=critical&archived=false&limit=5`);
        const data = await res.json();
        const criticalNotes = data.items || [];
        
        let existingBanner = document.getElementById('criticalAlertBanner');
        if (criticalNotes.length > 0) {
            if (!existingBanner) {
                existingBanner = document.createElement('div');
                existingBanner.id = 'criticalAlertBanner';
                existingBanner.style = `
                    background: #991b1b;
                    color: white;
                    padding: 0.75rem 1.5rem;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    font-size: 0.85rem;
                    font-weight: 700;
                    position: sticky;
                    top: 0;
                    z-index: 9999;
                    box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
                    animation: slideDown 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275);
                `;
                document.body.prepend(existingBanner);
            }
            existingBanner.innerHTML = `
                <div style="display:flex; align-items:center; gap: 1rem;">
                    <i class="fas fa-exclamation-triangle" style="font-size: 1.25rem; color: #fca5a5; animation: pulse-icon 1.5s infinite;"></i>
                    <span style="letter-spacing: 0.3px;">SYSTEM ALERT: ${criticalNotes.length} Student evaluation processes have STALLED (All examiners exhausted).</span>
                </div>
                <a href="notifications.html" style="background: white; color: #b91c1c; padding: 6px 16px; border-radius: 6px; text-decoration: none; font-size: 0.75rem; box-shadow: 0 2px 4px rgba(0,0,0,0.2); transition: all 0.2s;" onmouseover="this.style.transform='scale(1.05)'" onmouseout="this.style.transform='scale(1)'">
                    TAKE ACTION &nbsp;<i class="fas fa-arrow-right"></i>
                </a>
            `;
        } else if (existingBanner) {
            existingBanner.remove();
        }
    } catch (e) {
        console.error("Critical alert check failed", e);
    }
}

function showModal(id) {
    document.getElementById(id).style.display = 'flex';
    if (id === 'accountModal') loadAccountsList();
    if (id === 'addStudentModal') {
        if (typeof tinymce !== 'undefined' && tinymce.get('manualThesisTitle')) {
            tinymce.get('manualThesisTitle').setContent('');
        } else {
            // Wait for modal CSS transitions to complete before measuring dimensions
            setTimeout(() => initTinyMCE('#manualThesisTitle'), 250);
        }
    }
    if (id === 'editStudentModal') {
        if (typeof tinymce === 'undefined' || !tinymce.get('editThesisTitle')) {
            setTimeout(() => initTinyMCE('#editThesisTitle'), 250);
        }
    }
}

function closeModal(id) {
    document.getElementById(id).style.display = 'none';
}

async function loadStats() {
    try {
        const res = await fetch(`${API_BASE}/stats`);
        const data = await res.json();

        if (data.requirements) {
            systemRequirements = data.requirements;
            // Re-render table if on dashboard to update "Complete" checks
            if (document.body.dataset.page === 'dashboard') renderTablePage();
        }

        const totalStudentsEl = document.getElementById('statTotalStudents');
        if (totalStudentsEl) {
            totalStudentsEl.innerText = data.total_students || 0;
        }

        const active = data.examiner_status.find(s => s.status === 'active')?.count || 0;
        const ack = data.examiner_status.find(s => s.status === 'acknowledged')?.count || 0;
        const sub = data.examiner_status.find(s => s.status === 'submitted')?.count || 0;

        document.getElementById('statActive').innerText = active;
        document.getElementById('statAcknowledged').innerText = ack;
        if (document.getElementById('statSubmitted')) document.getElementById('statSubmitted').innerText = sub;
    } catch (e) {
        console.error("Failed to load stats", e);
    }
}

function changePageSize() {
    pageSize = parseInt(document.getElementById('pageSizeSelect').value);
    currentPage = 1;
    renderTablePage();
}

function prevPage() {
    if (currentPage > 1) {
        currentPage--;
        renderTablePage();
    }
}

function nextPage() {
    const maxPage = Math.ceil(filteredStudents.length / pageSize);
    if (currentPage < maxPage) {
        currentPage++;
        renderTablePage();
    }
}

async function loadStudents() {
    try {
        const res = await fetch(`${API_BASE}/students`);
        allStudents = await res.json();
        applyFilters();
    } catch (e) {
        console.error("Failed to load students", e);
    }
}

function toggleSidebar() {
    document.querySelector('.dashboard').classList.toggle('sidebar-collapsed');
}

function renderTablePage() {
    const tbody = document.querySelector('#studentTable tbody');
    if (!tbody) return;

    const start = (currentPage - 1) * pageSize;
    const end = start + pageSize;
    const pageData = filteredStudents.slice(start, end);

    tbody.innerHTML = '';
    pageData.forEach((s, index) => {
        const tr = document.createElement('tr');

        const indianAcks = s.examiners.filter(ex => ex.is_indian && ex.status === 'submitted').length;
        const foreignAcks = s.examiners.filter(ex => !ex.is_indian && ex.status === 'submitted').length;
        const isComplete = (indianAcks >= systemRequirements.indian) && (foreignAcks >= systemRequirements.foreign);

        if (isComplete) tr.classList.add('row-complete');

        const indianStatus = summarizeExaminers(s.examiners.filter(ex => ex.is_indian));
        const foreignStatus = summarizeExaminers(s.examiners.filter(ex => !ex.is_indian));

        const reportsHtml = s.examiners
            .filter(ex => ex.status === 'submitted')
            .map(ex => `<button class="btn" style="padding:0.2rem 0.5rem; background:rgba(16, 185, 129, 0.1); color:#10b981; border:1px solid rgba(16, 185, 129, 0.2)" onclick="viewReport(${ex.id})" title="View Report from ${ex.name}"><i class="fas fa-file-contract"></i></button>`)
            .join(' ');

        tr.innerHTML = `
            <td>${start + index + 1}</td>
            <td>
                <div style="display:flex; align-items:center; gap:8px">
                    <div>
                        <div style="font-weight:600">${s.name} ${isComplete ? '<i class="fas fa-check-circle" style="color:var(--success)"></i>' : ''}</div>
                        <div style="font-size:0.75rem; color:var(--text-muted)">${s.roll_no}</div>
                    </div>
                </div>
            </td>
            <td>${s.department}</td>
            <td>${indianStatus}</td>
            <td>${foreignStatus}</td>
            <td>
                <div style="display:flex; gap:5px; flex-wrap:wrap; align-items:center; min-height:40px;">
                    ${reportsHtml || '<span style="color:var(--text-muted); font-size:0.7rem">None</span>'}
                </div>
            </td>
            <td>
                <button class="btn" style="background:#6366f1; font-weight:600;" onclick="viewDetails(${JSON.stringify(s).replace(/"/g, '&quot;')})">Manage</button>
            </td>
        `;
        tbody.appendChild(tr);
    });

    // Update pagination info
    const info = document.getElementById('paginationInfo');
    if (info) {
        const total = filteredStudents.length;
        const actualEnd = Math.min(end, total);
        info.innerText = `Showing ${total === 0 ? 0 : start + 1} to ${actualEnd} of ${total} entries`;
    }
}

function summarizeExaminers(examiners) {
    const statusLabels = {
        'pending': '<i class="fas fa-clock"></i> Pending',
        'active': '<i class="fas fa-paper-plane"></i> Invited',
        'acknowledged': '<i class="fas fa-check"></i> Accepted',
        'submitted': '<i class="fas fa-check-double"></i> DONE',
        'rejected': '<i class="fas fa-times"></i> Declined',
        'skipped': '<i class="fas fa-history"></i> Expired'
    };
    return examiners.map(ex => `<span class="badge badge-${ex.status}" title="${ex.email}">${statusLabels[ex.status] || ex.status}</span>`).join(' ');
}

// Custom Modal Confirmation
function showConfirm(title, message, isDanger = true) {
    document.getElementById('confirmTitle').innerText = title;
    document.getElementById('confirmMessage').innerHTML = message;
    
    const icon = document.getElementById('confirmIcon');
    const confirmBtn = document.getElementById('confirmConfirmBtn');
    
    if (isDanger) {
        icon.style.color = '#ef4444';
        icon.style.background = 'rgba(239, 68, 68, 0.1)';
        icon.style.borderColor = 'rgba(239, 68, 68, 0.2)';
        icon.innerHTML = '<i class="fas fa-exclamation-triangle"></i>';
        confirmBtn.style.background = '#ef4444';
        confirmBtn.innerText = title.includes('Delete') || title.includes('Remove') ? 'Delete Permanently' : 'Confirm Action';
    } else {
        icon.style.color = 'var(--primary)';
        icon.style.background = 'rgba(79, 70, 229, 0.1)';
        icon.style.borderColor = 'rgba(79, 70, 229, 0.2)';
        icon.innerHTML = '<i class="fas fa-question-circle"></i>';
        confirmBtn.style.background = 'var(--primary)';
        confirmBtn.innerText = 'Confirm';
    }

    showModal('confirmModal');
    return new Promise((resolve) => {
        confirmPromise = resolve;
    });
}

function handleConfirm(result) {
    closeModal('confirmModal');
    if (confirmPromise) confirmPromise(result);
    confirmPromise = null;
}

async function handleUpload() {
    const file = document.getElementById('excelFileInput').files[0];
    if (!file) return alert("Select a file first");

    const formData = new FormData();
    formData.append('file', file);

    try {
        const res = await fetch(`${API_BASE}/upload-excel`, {
            method: 'POST',
            body: formData
        });
        const data = await res.json();
        showToast(data.message || "Upload successful!", "success");
        closeModal('uploadModal');
        loadStudents();
    } catch (e) {
        showToast("Upload failed", "error");
    }
}

async function handleAddAccount() {
    const email = document.getElementById('accEmail').value;
    const password = document.getElementById('accPass').value;

    const formData = new FormData();
    formData.append('email', email);
    formData.append('password', password);

    try {
        const res = await fetch(`${API_BASE}/accounts`, {
            method: 'POST',
            body: formData
        });
        showToast("Account added successfully", "success");
        document.getElementById('accEmail').value = '';
        document.getElementById('accPass').value = '';
        loadAccountsList();
    } catch (e) {
        showToast("Failed to add account", "error");
    }
}

async function loadAccountsList() {
    try {
        const res = await fetch(`${API_BASE}/accounts`);
        const accounts = await res.json();
        const container = document.getElementById('accountListContainer');
        container.innerHTML = '';

        if (accounts.length === 0) {
            container.innerHTML = '<p style="color:var(--text-muted); font-size:0.8rem">No accounts added yet.</p>';
        }

        accounts.forEach(acc => {
            const div = document.createElement('div');
            div.style = 'display:flex; justify-content:space-between; align-items:center; background:rgba(255,255,255,0.05); padding:0.5rem; border-radius:0.5rem; margin-bottom:0.5rem; border:1px solid var(--border)';
            div.innerHTML = `
                <span style="font-size:0.85rem">${acc.email}</span>
                <button class="btn" style="background:var(--danger); padding:0.25rem 0.5rem" onclick="deleteAccount(${acc.id})"><i class="fas fa-trash"></i></button>
            `;
            container.appendChild(div);
        });
    } catch (e) {
        console.error("Failed to load account list", e);
    }
}

async function deleteAccount(id) {
    const isConfirmed = await showConfirm("Remove Account", "Are you sure you want to remove this Outlook account from the rotation list?");
    if (!isConfirmed) return;

    try {
        const res = await fetch(`${API_BASE}/accounts/${id}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Server returned ' + res.status);
        showToast("Account removed successfully", "success");
        loadAccountsList();
    } catch (e) {
        showToast("Failed to remove account", "error");
        console.error(e);
    }
}

let globalAccounts = [];

async function viewDetails(student) {
    const res = await fetch(`${API_BASE}/accounts`);
    globalAccounts = await res.json();

    // Find if an account is already linked to this student
    const linkedEx = student.examiners.find(ex => ex.account_email);
    const linkedAccountEmail = linkedEx ? linkedEx.account_email : null;

    document.getElementById('modalStudentName').innerText = student.name;
    document.getElementById('modalLinkedSender').innerHTML = linkedAccountEmail ?
        `<i class="fas fa-link"></i> Linked Sender: ${linkedAccountEmail}` :
        `<i class="fas fa-unlink"></i> No Sender Linked Yet`;

    renderExaminerTable(student);

    document.querySelector('#examinerModal .modal').style.width = '1150px';
    showModal('examinerModal');
}

let examinerSortCol = 'priority';
let examinerSortAsc = true;
// Active student ID for modal context

function renderExaminerTable(student) {
    activeStudentForModal = student;
    const container = document.getElementById('examinerListContainer');
    container.innerHTML = '';

    // Sort local copy
    const sorted = [...student.examiners].sort((a, b) => {
        let valA = a[examinerSortCol];
        let valB = b[examinerSortCol];

        if (examinerSortCol === 'last_sent_at') {
            valA = valA ? new Date(valA).getTime() : 0;
            valB = valB ? new Date(valB).getTime() : 0;
        }

        if (valA < valB) return examinerSortAsc ? -1 : 1;
        if (valA > valB) return examinerSortAsc ? 1 : -1;
        return 0;
    });

    const table = document.createElement('table');
    table.style.tableLayout = 'fixed';
    table.style.width = '100%';

    const getIcon = (col) => {
        if (examinerSortCol !== col) return '<i class="fas fa-sort" style="opacity:0.3; margin-left:5px"></i>';
        return `<i class="fas fa-sort-${examinerSortAsc ? 'up' : 'down'}" style="margin-left:5px; color:var(--primary)"></i>`;
    };

    const getHeader = (label, col, width) => {
        const icon = getIcon(col);
        return `<th onclick="toggleExaminerSort('${col}')" style="cursor:pointer; text-align:left; width: ${width};">
            <div style="display:flex; align-items:center; justify-content:space-between; white-space:nowrap;">
                ${label} ${icon}
            </div>
        </th>`;
    };

    table.innerHTML = `
        <thead>
            <tr>
                ${getHeader('Examiner', 'name', '30%')}
                ${getHeader('Priority', 'priority', '12%')}
                ${getHeader('Status', 'status', '13%')}
                <th style="text-align:left; width: 12%; white-space:nowrap;">Reminders</th>
                ${getHeader('Last Sent', 'last_sent_at', '15%')}
                <th style="width: 18%; text-align:left; white-space:nowrap;">Action</th>
            </tr>
        </thead>
        <tbody></tbody>
    `;

    const tbody = table.querySelector('tbody');
    sorted.forEach(ex => {
        const tr = document.createElement('tr');
        const isPending = ex.status === 'pending';
        const isActive = ex.status === 'active';

        let lastSentStr = "-";
        if (ex.last_sent_at) {
            const d = new Date(ex.last_sent_at);
            lastSentStr = d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        }

        const statusLabels = {
            'pending': 'Pending',
            'active': 'Invited',
            'acknowledged': 'Accepted',
            'submitted': 'Done',
            'rejected': 'Declined',
            'skipped': 'Expired'
        };

        tr.innerHTML = `
            <td style="text-align:left; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
                <div style="font-weight:600" title="${ex.name}">${ex.name}</div>
                <div style="font-size:0.75rem; color:var(--text-muted)" title="${ex.email}">${ex.email} (${ex.country})</div>
            </td>
            <td style="text-align:left;">${ex.priority}</td>
            <td style="text-align:left;"><span class="badge badge-${ex.status}">${statusLabels[ex.status] || ex.status}</span></td>
            <td style="text-align:left;">${ex.sent_count} / 3</td>
            <td style="text-align:left; font-size: 0.8rem; color: var(--text-muted)">${lastSentStr}</td>
            <td style="text-align:left;">
                ${(isPending || isActive) ? `
                    <div style="display:flex; flex-direction:column; gap: 5px; width: 100%;">
                        <select id="acc_select_${ex.id}" style="width:100%; background:rgba(255,255,255,0.05); border:1px solid var(--border); color:white; border-radius:4px; padding:4px; font-size:0.8rem;">
                            ${globalAccounts.map(a => `<option value="${a.id}" ${ex.outlook_account_id == a.id ? 'selected' : ''}>${a.email}</option>`).join('')}
                        </select>
                        <button class="btn" 
                                 style="padding: 0.35rem 0.75rem; font-size: 0.8rem; display: flex; align-items: center; gap: 5px; justify-content: center; width: 100%;
                                        background: ${isActive ? 'rgba(245, 158, 11, 0.1)' : 'var(--primary)'}; 
                                        border: 1px solid ${isActive ? 'rgba(245, 158, 11, 0.5)' : 'transparent'}; 
                                        color: ${isActive ? '#fbbf24' : 'white'};"
                                 onclick="triggerEmail(${ex.id}, null)">
                            <i class="fas ${isActive ? 'fa-redo' : 'fa-paper-plane'}"></i> ${isActive ? 'Re-send' : 'Invite'}
                        </button>
                    </div>
                ` : (ex.status === 'submitted' ? `
                    <button class="btn" style="width: 100%; background:rgba(16, 185, 129, 0.1); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.2);" onclick="viewReport(${ex.id})">
                        <i class="fas fa-file-alt"></i> View Report
                    </button>
                ` : (ex.status === 'acknowledged' ?
                '<span style="font-size:0.8rem; color: #38bdf8; font-weight:600"><i class="fas fa-hourglass-half"></i> Awaiting Report</span>' :
                '<span style="font-size:0.8rem; color:var(--text-muted)">Process Finished</span>'))}
            </td>
        `;
        tbody.appendChild(tr);
    });
    container.appendChild(table);
}

function toggleExaminerSort(col) {
    if (examinerSortCol === col) {
        examinerSortAsc = !examinerSortAsc;
    } else {
        examinerSortCol = col;
        examinerSortAsc = true;
    }
    renderExaminerTable(activeStudentForModal);
}

async function triggerEmail(examinerId, linkedAccountId = null) {
    let accountId = linkedAccountId;
    let accountEmail = "the linked account";

    if (!accountId) {
        const select = document.getElementById(`acc_select_${examinerId}`);
        if (select) {
            accountId = select.value;
            accountEmail = select.options[select.selectedIndex].text;
        }
    }

    if (!accountId) return showToast("No sender account available.", "error");

    const confirmed = await showConfirm(
        "Send Invitation?",
        `Are you sure you want to send an invitation email using <strong>${accountEmail}</strong>?`
    );

    if (!confirmed) return;

    try {
        const res = await fetch(`${API_BASE}/trigger-first-email?examiner_id=${examinerId}&account_id=${accountId}`, {
            method: 'POST'
        });
        const data = await res.json();
        if (data.status === 'success') {
            showToast("Email sent manually!", "success");
            closeModal('examinerModal');
            loadStudents();
        } else {
            showToast("Failed: " + data.detail, "error");
        }
    } catch (e) {
        showToast("Error triggering email", "error");
    }
}

async function handleManualSave() {
    const data = {
        student_name: document.getElementById('manualName').value,
        student_id: document.getElementById('manualRoll').value,
        thesis_title: (typeof tinymce !== 'undefined' && tinymce.get('manualThesisTitle')) ? tinymce.get('manualThesisTitle').getContent() : document.getElementById('manualThesisTitle').value,
        department: document.getElementById('manualDept').value,
        thesis_submission_date: document.getElementById('manualThesisDate').value || null,
        synopsis_seminar_date: document.getElementById('manualSynopsisDate').value || null,
        conf_refereed_published: parseInt(document.getElementById('manualConfRef').value) || 0,
        journal_refereed_published: parseInt(document.getElementById('manualJourRef').value) || 0,
        conf_submitted: parseInt(document.getElementById('manualConfSub').value) || 0,
        journal_submitted: parseInt(document.getElementById('manualJourSub').value) || 0,
        patents_filed: parseInt(document.getElementById('manualPatentsFiled').value) || 0,
        patents_granted: parseInt(document.getElementById('manualPatentsGranted').value) || 0,
        examiners: []
    };

    if (!data.student_name || !data.student_id) return showToast("Student Name and Roll Number are required", "error");

    // Collect Indian
    const indianEmails = document.querySelectorAll('.indian-email');
    const indianNames = document.querySelectorAll('.indian-name');
    indianEmails.forEach((el, i) => {
        if (el.value) {
            const nameVal = indianNames[i].value.trim() || `Indian Examiner ${i + 1}`;
            data.examiners.push({
                name: nameVal,
                email: el.value.trim(),
                country: 'India',
                is_indian: true,
                priority: i + 1
            });
        }
    });

    // Collect Foreign
    const foreignEmails = document.querySelectorAll('.foreign-email');
    const foreignNames = document.querySelectorAll('.foreign-name');
    foreignEmails.forEach((el, i) => {
        if (el.value) {
            const nameVal = foreignNames[i].value.trim() || `Foreign Examiner ${i + 1}`;
            data.examiners.push({
                name: nameVal,
                email: el.value.trim(),
                country: 'Other',
                is_indian: false,
                priority: i + 1
            });
        }
    });

    try {
        const res = await fetch(`${API_BASE}/students`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        const result = await res.json();
        const rollNo = result.roll_no;

        // Handle File Uploads if any
        const thesis = document.getElementById('manualThesisFile').files[0];
        const synopsis = document.getElementById('manualSynopsisFile').files[0];
        const plagiarism = document.getElementById('manualPlagiarismFile').files[0];

        if (thesis || synopsis || plagiarism) {
            const formData = new FormData();
            if (thesis) formData.append('thesis', thesis);
            if (synopsis) formData.append('synopsis', synopsis);
            if (plagiarism) formData.append('plagiarism', plagiarism);

            await fetch(`${API_BASE}/students/${rollNo}/upload-docs`, {
                method: 'POST',
                body: formData
            });
        }

        showToast("Student added successfully!", "success");
        closeModal('addStudentModal');
        loadStudents();
    } catch (e) {
        showToast("Failed to save student", "error");
    }
}

let allManageStudents = [];
let filteredManageStudents = [];
let manageCurrentPage = 1;
let managePageSize = 10;
let manageSortCol = '';
let manageSortDir = 'asc'; // 'asc' or 'desc'

async function loadStudentsForManagement() {
    try {
        const res = await fetch(`${API_BASE}/students`);
        const students = await res.json();
        const tbody = document.querySelector('#manageStudentTable tbody');
        if (!tbody) return; // Might not be on the management page

        allManageStudents = students;
        filteredManageStudents = [...allManageStudents];
        manageCurrentPage = 1;

        // Build the dictionary for fast lookups by ID
        studentsData = {};
        allManageStudents.forEach(s => {
            studentsData[s.id] = s;
        });

        // If there's an active search, apply it
        const searchInput = document.getElementById('manageSearchInput');
        if (searchInput && searchInput.value.trim() !== '') {
            handleManageSearch();
        } else {
            renderManageStudents();
        }
    } catch (e) {
        console.error("Failed to load students for management", e);
    }
}

function handleManageSearch() {
    const term = document.getElementById('manageSearchInput').value.toLowerCase().trim();
    if (!term) {
        filteredManageStudents = [...allManageStudents];
    } else {
        filteredManageStudents = allManageStudents.filter(s => 
            (s.name || '').toLowerCase().includes(term) ||
            (s.roll_no || '').toLowerCase().includes(term) ||
            (s.department || '').toLowerCase().includes(term)
        );
    }
    manageCurrentPage = 1;
    applyManageSorting();
    renderManageStudents();
}

function handleManageSort(col) {
    if (manageSortCol === col) {
        manageSortDir = manageSortDir === 'asc' ? 'desc' : 'asc';
    } else {
        manageSortCol = col;
        manageSortDir = 'asc';
    }
    
    // Update Icons
    ['roll_no', 'name', 'department', 'status'].forEach(c => {
        const icon = document.getElementById(`sortIcon_${c}`);
        if (!icon) return;
        if (c === manageSortCol) {
            icon.className = manageSortDir === 'asc' ? 'fas fa-sort-up' : 'fas fa-sort-down';
            icon.style.color = 'var(--primary)';
        } else {
            icon.className = 'fas fa-sort';
            icon.style.color = 'var(--text-muted)';
        }
    });

    applyManageSorting();
    renderManageStudents();
}

function applyManageSorting() {
    if (!manageSortCol) return;

    filteredManageStudents.sort((a, b) => {
        let valA, valB;
        
        if (manageSortCol === 'status') {
            valA = (!a.synopsis_file || !a.thesis_file || !a.plagiarism_file) ? 0 : 1;
            valB = (!b.synopsis_file || !b.thesis_file || !b.plagiarism_file) ? 0 : 1;
        } else {
            valA = (a[manageSortCol] || '').toString().toLowerCase();
            valB = (b[manageSortCol] || '').toString().toLowerCase();
        }

        if (valA < valB) return manageSortDir === 'asc' ? -1 : 1;
        if (valA > valB) return manageSortDir === 'asc' ? 1 : -1;
        return 0;
    });
}


function renderManageStudents() {
    const tbody = document.querySelector('#manageStudentTable tbody');
    if (!tbody) return;

    tbody.innerHTML = '';
    
    // Calculate Pagination Bounds
    const total = filteredManageStudents.length;
    const startObj = (manageCurrentPage - 1) * managePageSize;
    const endObj = Math.min(startObj + managePageSize, total);
    
    const pageData = filteredManageStudents.slice(startObj, endObj);

    if (pageData.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding: 2rem; color:var(--text-muted)">No students match your search.</td></tr>`;
    } else {
        pageData.forEach((s, index) => {
            const tr = document.createElement('tr');
            const isIncomplete = !s.synopsis_file || !s.thesis_file || !s.plagiarism_file;
            tr.innerHTML = `
                <td style="color:var(--text-muted); font-weight:600">${startObj + index + 1}</td>
                <td style="font-weight:600; color:var(--text-muted)">${s.roll_no}</td>
                <td style="font-weight:600">${s.name}</td>
                <td>${s.department}</td>
                <td>
                    ${isIncomplete ? 
                        `<span class="badge" style="background: rgba(239, 68, 68, 0.1); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.1); padding: 0.25rem 0.5rem; font-size: 0.75rem;">
                            <i class="fas fa-exclamation-triangle"></i> Incomplete
                         </span>` : 
                        `<span class="badge" style="background: rgba(16, 185, 129, 0.1); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.1); padding: 0.25rem 0.5rem; font-size: 0.75rem;">
                            <i class="fas fa-check-circle"></i> Ready
                         </span>`
                    }
                </td>
                <td>
                    <button class="btn" style="background: rgba(79, 70, 229, 0.1); color: var(--primary); border: 1px solid rgba(79, 70, 229, 0.2); margin-right: 0.5rem;" 
                            onclick="viewStudentDetails(${s.id})">
                        <i class="fas fa-eye"></i> View
                    </button>
                    <button class="btn" style="background: rgba(245, 158, 11, 0.1); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.2); margin-right: 0.5rem;" 
                            onclick="openEditStudentModal(${s.id})">
                        <i class="fas fa-edit"></i> Edit
                    </button>
                    <button class="btn" style="background: rgba(239, 68, 68, 0.1); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.2);" 
                            onclick="deleteStudent(${s.id})">
                        <i class="fas fa-trash"></i> Delete
                    </button>
                </td>
            `;
            tbody.appendChild(tr);
        });
    }

    // Update info text
    const infoSpan = document.getElementById('managePageInfo');
    if (infoSpan) {
        infoSpan.innerText = total > 0 
            ? `Showing ${startObj + 1} to ${endObj} of ${total} students` 
            : 'Showing 0 students';
    }

    renderManagePaginationControls(total);
}

function renderManagePaginationControls(total) {
    const container = document.getElementById('managePaginationControls');
    if (!container) return;
    
    container.innerHTML = '';
    const totalPages = Math.ceil(total / managePageSize);
    if (totalPages <= 1) return;

    const createButton = (text, iconHTML, isDisabled, onClick) => {
        const btn = document.createElement('button');
        btn.className = 'btn';
        btn.style.display = 'inline-flex';
        btn.style.alignItems = 'center';
        btn.style.justifyContent = 'center';
        btn.style.gap = '0.5rem';
        btn.style.padding = '0.4rem 1.25rem';
        btn.style.borderRadius = '0.5rem';
        btn.style.fontWeight = '600';
        btn.style.fontSize = '0.85rem';
        btn.style.transition = 'all 0.2s';
        btn.innerHTML = iconHTML;

        if (isDisabled) {
            btn.style.background = 'rgba(255,255,255,0.02)';
            btn.style.color = 'var(--text-muted)';
            btn.style.cursor = 'not-allowed';
            btn.style.border = '1px solid rgba(255,255,255,0.05)';
            btn.disabled = true;
        } else {
            btn.style.background = 'var(--card-bg)';
            btn.style.color = 'var(--text-main)';
            btn.style.cursor = 'pointer';
            btn.style.border = '1px solid var(--border)';
            btn.onmouseover = () => { btn.style.background = 'var(--primary)'; btn.style.color = 'white'; btn.style.borderColor = 'var(--primary)'; };
            btn.onmouseout = () => { btn.style.background = 'var(--card-bg)'; btn.style.color = 'var(--text-main)'; btn.style.border = '1px solid var(--border)'; };
            btn.onclick = onClick;
        }
        return btn;
    };

    container.appendChild(
        createButton(
            'Prev', 
            '<i class="fas fa-arrow-left" style="margin-right: 0.5rem;"></i> Prev', 
            manageCurrentPage === 1,
            () => { manageCurrentPage--; renderManageStudents(); }
        )
    );


    container.appendChild(
        createButton(
            'Next', 
            'Next <i class="fas fa-arrow-right" style="margin-left: 0.5rem;"></i>', 
            manageCurrentPage === totalPages,
            () => { manageCurrentPage++; renderManageStudents(); }
        )
    );
}

function openEditStudentModal(id) {
    const s = studentsData[id];
    if (!s) return;

    activeEditStudentId = id;
    document.getElementById('editRoll').value = s.roll_no;
    document.getElementById('editName').value = s.name;
    const thesisTitle = s.thesis_title || '';
    if (typeof tinymce !== 'undefined' && tinymce.get('editThesisTitle')) {
        tinymce.get('editThesisTitle').setContent(thesisTitle);
    } else {
        document.getElementById('editThesisTitle').value = thesisTitle;
    }
    document.getElementById('editDept').value = s.department;
    document.getElementById('editThesisDate').value = s.thesis_submission_date || '';
    document.getElementById('editSynopsisDate').value = s.synopsis_seminar_date || '';
    document.getElementById('editConfRef').value = s.conf_refereed_published || 0;
    document.getElementById('editJourRef').value = s.journal_refereed_published || 0;
    document.getElementById('editConfSub').value = s.conf_submitted || 0;
    document.getElementById('editJourSub').value = s.journal_submitted || 0;
    document.getElementById('editPatentsFiled').value = s.patents_filed || 0;
    document.getElementById('editPatentsGranted').value = s.patents_granted || 0;

    // Set file status
    const hasThesis = !!s.thesis_file;
    const hasSynopsis = !!s.synopsis_file;
    const hasPlagiarism = !!s.plagiarism_file;
    document.getElementById('thesisFileStatus').innerText = hasThesis ? "✓ Uploaded" : "";
    document.getElementById('synopsisFileStatus').innerText = hasSynopsis ? "✓ Uploaded" : "";
    document.getElementById('plagiarismFileStatus').innerText = hasPlagiarism ? "✓ Uploaded" : "";

    // Reset file inputs
    document.getElementById('editThesisFile').value = '';
    document.getElementById('editSynopsisFile').value = '';
    document.getElementById('editPlagiarismFile').value = '';

    // Populate Existing Examiners
    const indianContainer = document.getElementById('existingIndianList');
    const foreignContainer = document.getElementById('existingForeignList');
    indianContainer.innerHTML = '';
    foreignContainer.innerHTML = '';

    const examiners = s.examiners || [];
    examiners.forEach(ex => {
        const div = document.createElement('div');
        div.style = "display:flex; justify-content:space-between; padding:0.5rem; background:rgba(255,255,255,0.03); border-radius:4px; margin-bottom:0.4rem; font-size:0.85rem";

        let statusBadge = `<span style="color:var(--text-muted); font-size:0.75rem">${ex.status}</span>`;
        if (ex.status === 'accepted') statusBadge = `<span style="color:var(--success); font-size:0.75rem"><i class="fas fa-check-circle"></i> Accepted</span>`;
        if (ex.status === 'rejected') statusBadge = `<span style="color:var(--error); font-size:0.75rem"><i class="fas fa-times-circle"></i> Rejected</span>`;

        div.innerHTML = `
            <span>${ex.name} <br/> <small style="color:var(--text-muted)">${ex.email}</small></span>
            <div style="text-align:right">${statusBadge}</div>
        `;

        if (ex.is_indian) indianContainer.appendChild(div);
        else foreignContainer.appendChild(div);
    });

    if (indianContainer.innerHTML === '') indianContainer.innerHTML = '<p style="font-size:0.8rem; color:var(--text-muted)">No Indian examiners yet.</p>';
    if (foreignContainer.innerHTML === '') foreignContainer.innerHTML = '<p style="font-size:0.8rem; color:var(--text-muted)">No Foreign examiners yet.</p>';

    // Clear the "Add More" lists
    document.getElementById('editIndianList').innerHTML = '';
    document.getElementById('editForeignList').innerHTML = '';

    showModal('editStudentModal');
}

async function updateStudent() {
    const roll = document.getElementById('editRoll').value;
    const name = document.getElementById('editName').value;
    const thesisTitle = (typeof tinymce !== 'undefined' && tinymce.get('editThesisTitle')) ? tinymce.get('editThesisTitle').getContent() : document.getElementById('editThesisTitle').value;
    const dept = document.getElementById('editDept').value;
    const thesisDate = document.getElementById('editThesisDate').value || null;
    const synopsisDate = document.getElementById('editSynopsisDate').value || null;
    const confRef = parseInt(document.getElementById('editConfRef').value) || 0;
    const jourRef = parseInt(document.getElementById('editJourRef').value) || 0;
    const confSub = parseInt(document.getElementById('editConfSub').value) || 0;
    const jourSub = parseInt(document.getElementById('editJourSub').value) || 0;
    const patentsFiled = parseInt(document.getElementById('editPatentsFiled').value) || 0;
    const patentsGranted = parseInt(document.getElementById('editPatentsGranted').value) || 0;

    const new_examiners = [];
    document.querySelectorAll('.new-indian-email').forEach((el, i) => {
        if (el.value) {
            const name = document.querySelectorAll('.new-indian-name')[i].value || `Indian Examiner ${i + 1}`;
            new_examiners.push({ name, email: el.value, country: 'India', is_indian: true, priority: 99 });
        }
    });
    document.querySelectorAll('.new-foreign-email').forEach((el, i) => {
        if (el.value) {
            const name = document.querySelectorAll('.new-foreign-name')[i].value || `Foreign Examiner ${i + 1}`;
            new_examiners.push({ name, email: el.value, country: 'Other', is_indian: false, priority: 99 });
        }
    });

    try {
        const res = await fetch(`${API_BASE}/students/${activeEditStudentId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                roll_no: roll,
                name: name,
                thesis_title: thesisTitle,
                department: dept,
                thesis_submission_date: thesisDate,
                synopsis_seminar_date: synopsisDate,
                conf_refereed_published: confRef,
                journal_refereed_published: jourRef,
                conf_submitted: confSub,
                journal_submitted: jourSub,
                patents_filed: patentsFiled,
                patents_granted: patentsGranted,
                new_examiners: new_examiners
            })
        });

        if (res.ok) {
            // Handle File Uploads if any
            const thesis = document.getElementById('editThesisFile').files[0];
            const synopsis = document.getElementById('editSynopsisFile').files[0];
            const plagiarism = document.getElementById('editPlagiarismFile').files[0];

            if (thesis || synopsis || plagiarism) {
                const formData = new FormData();
                if (thesis) formData.append('thesis', thesis);
                if (synopsis) formData.append('synopsis', synopsis);
                if (plagiarism) formData.append('plagiarism', plagiarism);

                await fetch(`${API_BASE}/students/${roll}/upload-docs`, {
                    method: 'POST',
                    body: formData
                });
            }

            showToast("Student info updated successfully!", "success");
            closeModal('editStudentModal');
            loadStudentsForManagement();
        } else {
            showToast("Failed to update student info", "error");
        }
    } catch (e) {
        console.error(e);
        showToast("Network error.", "error");
    }
}

async function deleteStudent(id) {
    const isConfirmed = await showConfirm(
        "Permanent Deletion", 
        "Are you sure you want to completely remove this student, their thesis records, and all examiner histories? <br/><br/> <strong style='color:#ef4444'>This action is irreversible.</strong>"
    );

    if (!isConfirmed) return;

    try {
        const res = await fetch(`${API_BASE}/students/${id}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Server returned ' + res.status);
        
        showToast("Student deleted permanently", "success");
        loadStudentsForManagement();
    } catch (e) {
        showToast("Failed to delete student. System error.", "error");
        console.error(e);
    }
}

async function viewStudentDetails(id) {
    const s = studentsData[id];
    if (!s) return;

    const container = document.getElementById('viewStudentContent');
    container.innerHTML = `
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 2rem;">
            <div>
                <div class="modal-section" style="margin-bottom: 1.5rem">
                    <h4 style="color:var(--text-main); margin-bottom:1rem"><i class="fas fa-info-circle"></i> Academic Profile</h4>
                    <div style="display:grid; grid-template-columns: 120px 1fr; gap: 0.5rem; font-size: 0.9rem;">
                        <div style="color:var(--text-muted)">Name:</div><div style="font-weight:600">${s.name}</div>
                        <div style="color:var(--text-muted)">Roll No:</div><div style="font-weight:600">${s.roll_no}</div>
                        <div style="color:var(--text-muted)">Dept:</div><div>${s.department}</div>
                        <div style="color:var(--text-muted)">Supervisor:</div><div>${s.supervisor_name || 'N/A'}</div>
                    </div>
                </div>

                <div class="modal-section" style="margin-bottom: 1.5rem">
                    <h4 style="color:var(--text-main); margin-bottom:1rem"><i class="fas fa-book"></i> Thesis Title</h4>
                    <p style="font-size: 0.95rem; line-height: 1.5; color: var(--text-main);">${s.thesis_title}</p>
                </div>

                <div class="modal-section">
                    <h4 style="color:var(--text-main); margin-bottom:1rem"><i class="fas fa-file-pdf"></i> Document Status</h4>
                    <div style="display:flex; flex-direction:column; gap:0.5rem">
                        <div style="display:flex; justify-content:space-between; align-items:center; padding: 0.5rem; background: rgba(255,255,255,0.02); border-radius: 4px;">
                            <span>Synopsis</span>
                            ${s.synopsis_file ? `<span style="color:var(--success)"><i class="fas fa-check-circle"></i> Uploaded</span>` : `<span style="color:var(--danger)"><i class="fas fa-times-circle"></i> Missing</span>`}
                        </div>
                        <div style="display:flex; justify-content:space-between; align-items:center; padding: 0.5rem; background: rgba(255,255,255,0.02); border-radius: 4px;">
                            <span>Thesis</span>
                            ${s.thesis_file ? `<span style="color:var(--success)"><i class="fas fa-check-circle"></i> Uploaded</span>` : `<span style="color:var(--danger)"><i class="fas fa-times-circle"></i> Missing</span>`}
                        </div>
                        <div style="display:flex; justify-content:space-between; align-items:center; padding: 0.5rem; background: rgba(255,255,255,0.02); border-radius: 4px;">
                            <span>Plagiarism Report</span>
                            ${s.plagiarism_file ? `<span style="color:var(--success)"><i class="fas fa-check-circle"></i> Uploaded</span>` : `<span style="color:var(--danger)"><i class="fas fa-times-circle"></i> Missing</span>`}
                        </div>
                    </div>
                </div>
            </div>

            <div>
                <div class="modal-section" style="margin-bottom: 1.5rem; border-color: var(--primary)">
                    <h4 style="color:var(--primary); margin-bottom:1rem"><i class="fas fa-user-tie"></i> Assigned Examiners</h4>
                    <div style="display:flex; flex-direction:column; gap:0.75rem">
                        ${s.examiners && s.examiners.length > 0 ? s.examiners.map(ex => `
                            <div style="padding:0.75rem; background:rgba(0,0,0,0.2); border-radius:8px; border-left: 3px solid ${ex.is_indian ? 'var(--success)' : 'var(--primary)'}">
                                <div style="display:flex; justify-content:space-between">
                                    <div style="font-weight:600">${ex.name}</div>
                                    <div style="font-size:0.7rem; text-transform:uppercase; color:var(--text-muted)">${ex.is_indian ? 'Indian' : 'Foreign'}</div>
                                </div>
                                <div style="font-size:0.8rem; color:var(--text-muted)">${ex.email}</div>
                                <div style="font-size:0.7rem; color:var(--accent); margin-top:2px;">Status: ${ex.status.toUpperCase()}</div>
                            </div>
                        `).join('') : '<p style="color:var(--text-muted); font-size:0.85rem">No examiners assigned yet.</p>'}
                    </div>
                </div>

                <div class="modal-section">
                    <h4 style="color:var(--text-main); margin-bottom:1rem"><i class="fas fa-calendar-alt"></i> Milestones</h4>
                    <div style="display:grid; grid-template-columns: 140px 1fr; gap: 0.5rem; font-size: 0.85rem;">
                        <span style="color:var(--text-muted)">Submitted on:</span><span>${s.thesis_submission_date || 'N/A'}</span>
                        <span style="color:var(--text-muted)">Synopsis Seminar:</span><span>${s.synopsis_seminar_date || 'N/A'}</span>
                        <span style="color:var(--text-muted)">Record Created:</span><span>${new Date(s.created_at).toLocaleDateString()}</span>
                    </div>
                </div>
            </div>
        </div>
    `;

    document.getElementById('viewEditBridgeBtn').onclick = () => {
        closeModal('viewStudentModal');
        openEditStudentModal(id);
    };

    showModal('viewStudentModal');
}


async function viewReport(examinerId) {
    try {
        const res = await fetch(`${API_BASE}/examiner-submission/${examinerId}`);
        const data = await res.json();
        if (!data) return showToast("Report not found", "error");
        activeReportData = data;

        const options = [
            "The thesis in its present form is commended for the award of the Ph.D. degree.",
            "The thesis is commended for the award of the Ph.D. degree. Suggestions for improvement may be considered at the viva voce. Revised thesis need not be sent to me.",
            "The thesis should be revised. I would like to see the revised thesis before I give further recommendations.",
            "The thesis is not acceptable for the award of the Ph.D. degree."
        ];

        const container = document.getElementById('reportContent');
        container.innerHTML = `
            <div style="background:rgba(255,255,255,0.02); padding:1.5rem; border-radius:1rem; border:1px solid var(--border)">
                <h4 style="color:var(--accent); margin-bottom:1rem; font-size:0.9rem; text-transform:uppercase;">Overall Recommendation</h4>
                <div style="display:flex; flex-direction:column; gap:0.5rem">
                    ${options.map((opt, i) => `
                        <div style="display:flex; gap:10px; align-items:flex-start; opacity: ${data.recommendation === (i + 1) ? '1' : '0.5'}">
                            <i class="fas ${data.recommendation === (i + 1) ? 'fa-check-square' : 'fa-square'}" style="color: ${data.recommendation === (i + 1) ? 'var(--success)' : 'var(--text-muted)'}; margin-top:3px"></i>
                            <span style="font-size:0.9rem; ${data.recommendation === (i + 1) ? 'font-weight:700;' : ''}">${opt}</span>
                        </div>
                    `).join('')}
                </div>
            </div>

            <div style="background:rgba(255,255,255,0.02); padding:1.5rem; border-radius:1rem; border:1px solid var(--border)">
                <h4 style="color:var(--accent); margin-bottom:1rem; font-size:0.9rem; text-transform:uppercase;">Best Thesis Nomination</h4>
                <div style="display:flex; gap:2rem; margin-bottom:0.5rem">
                    <div style="display:flex; align-items:center; gap:8px; opacity: ${data.is_best_thesis_nominated ? '1' : '0.5'}">
                        <i class="fas ${data.is_best_thesis_nominated ? 'fa-check-square' : 'fa-square'}" style="color: ${data.is_best_thesis_nominated ? 'var(--success)' : 'var(--text-muted)'}"></i>
                        <span style="font-size:0.9rem; font-weight: ${data.is_best_thesis_nominated ? '700' : '400'}">YES</span>
                    </div>
                    <div style="display:flex; align-items:center; gap:8px; opacity: ${!data.is_best_thesis_nominated ? '1' : '0.5'}">
                        <i class="fas ${!data.is_best_thesis_nominated ? 'fa-check-square' : 'fa-square'}" style="color: ${!data.is_best_thesis_nominated ? 'var(--danger)' : 'var(--text-muted)'}"></i>
                        <span style="font-size:0.9rem; font-weight: ${!data.is_best_thesis_nominated ? '700' : '400'}">NO</span>
                    </div>
                </div>
            </div>

            <div style="background:rgba(255,255,255,0.02); padding:1.5rem; border-radius:1rem; border:1px solid var(--border)">
                <h4 class="section-title" style="color:var(--accent); margin-bottom:1rem; font-size:0.9rem; text-transform:uppercase;">Detailed Report</h4>
                <p class="content-box" style="white-space:pre-wrap; color:var(--text-main); font-size:1rem; line-height:1.7;">${data.detailed_report}</p>
            </div>
        `;

        showModal('reportModal');
    } catch (e) {
        showToast("Error loading report", "error");
    }
}

function printReport() {
    const printWindow = window.open('', '_blank', 'width=960,height=1100');
    const studentName = document.getElementById('modalStudentName').innerText;

    printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <title>Thesis Evaluation Report - ${studentName}</title>
            <link href="https://fonts.googleapis.com/css2?family=Noto+Sans:wght@400;600;700;800&display=swap" rel="stylesheet">
            <style>
                * { box-sizing: border-box; margin: 0; padding: 0; }

                /* Screen: grey canvas with centred A4 paper card */
                body {
                    background: #64748b;
                    font-family: 'Noto Sans', Arial, sans-serif;
                    color: #1e293b;
                    min-height: 100vh;
                    padding-top: 70px; /* room for fixed toolbar */
                }

                /* Fixed toolbar */
                .toolbar {
                    position: fixed;
                    top: 0; left: 0; right: 0;
                    height: 56px;
                    background: #1e293b;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    padding: 0 24px;
                    z-index: 1000;
                    box-shadow: 0 2px 8px rgba(0,0,0,0.4);
                }
                .toolbar-title {
                    color: #94a3b8;
                    font-size: 13px;
                    font-weight: 600;
                }
                .btn-print {
                    background: #4f46e5;
                    color: white;
                    border: none;
                    padding: 8px 20px;
                    border-radius: 6px;
                    font-size: 13px;
                    font-weight: 600;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    font-family: inherit;
                }
                .btn-print:hover { background: #4338ca; }

                /* A4 paper card */
                .page {
                    background: #ffffff;
                    width: 210mm;
                    min-height: 297mm;
                    margin: 24px auto 48px auto;
                    padding: 2cm;
                    box-shadow: 0 4px 24px rgba(0,0,0,0.35);
                    line-height: 1.6;
                    font-size: 13px;
                }

                /* Content styles */
                .doc-header { text-align: center; border-bottom: 2px solid #4f46e5; padding-bottom: 16px; margin-bottom: 24px; }
                .doc-header img { width: 100%; max-height: 110px; object-fit: contain; }
                .sub-title { font-size: 11px; color: #64748b; margin-top: 8px; border-top: 1px solid #e2e8f0; padding-top: 8px; }
                .candidate-box { background: #f8fafc; padding: 20px; border: 1px solid #e2e8f0; margin-bottom: 24px; }
                .meta-row { display: grid; grid-template-columns: 155px 1fr; gap: 4px; margin-bottom: 8px; border-bottom: 1px solid #f1f5f9; padding-bottom: 6px; align-items: start; }
                .meta-label { font-weight: 700; color: #475569; font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.5px; padding-top: 2px; }
                .meta-value { font-weight: 600; color: #1e293b; font-size: 13px; line-height: 1.5; }
                .section { margin-bottom: 22px; }
                .section-title { font-size: 10px; font-weight: 700; color: #4f46e5; text-transform: uppercase; letter-spacing: 1px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; margin-bottom: 12px; }
                .content-box { font-size: 13px; color: #334155; white-space: pre-wrap; }
                .recommendation-row { display: flex; gap: 10px; margin-bottom: 10px; align-items: flex-start; }
                .checkbox { width: 15px; height: 15px; border: 2px solid #94a3b8; display: inline-flex; align-items: center; justify-content: center; font-size: 11px; flex-shrink: 0; margin-top: 2px; }
                .checkbox.checked { border-color: #059669; color: #059669; }
                .doc-footer { margin-top: 32px; border-top: 1px solid #e2e8f0; padding-top: 14px; font-size: 11px; color: #64748b; }

                /* Print: hide toolbar, reset background, use A4 margins */
                @media print {
                    @page { size: A4; margin: 2cm; }
                    body { background: none; padding-top: 0; }
                    .toolbar { display: none; }
                    .page { width: 100%; min-height: unset; margin: 0; padding: 0; box-shadow: none; }
                }
            </style>
        </head>
        <body>
            <div class="toolbar">
                <span class="toolbar-title">&#128196; Thesis Evaluation Report &mdash; ${studentName}</span>
                <button class="btn-print" onclick="window.print()">&#128424; &nbsp;Print Report</button>
            </div>

            <div class="page">
                <div class="doc-header">
                    <img src="/img/acadres_header.jpg" alt="Institute Header">
                    <p class="sub-title">PhD Thesis Evaluation Report &nbsp;|&nbsp; Confidential</p>
                </div>

                <div class="candidate-box">
                    <div class="meta-row">
                        <div class="meta-label">Name of Examiner:</div>
                        <div class="meta-value">${activeReportData.examiner_name}</div>
                    </div>
                    <div class="meta-row">
                        <div class="meta-label">Name of Student:</div>
                        <div class="meta-value">${activeReportData.student_name}</div>
                    </div>
                    <div class="meta-row">
                        <div class="meta-label">Roll Number:</div>
                        <div class="meta-value">${activeReportData.student_roll}</div>
                    </div>
                    <div class="meta-row">
                        <div class="meta-label">Thesis Title:</div>
                        <div class="meta-value">${activeReportData.thesis_title}</div>
                    </div>
                    <div class="meta-row">
                        <div class="meta-label">Department:</div>
                        <div class="meta-value">${activeReportData.department}</div>
                    </div>
                </div>

                <div class="section">
                    <div class="section-title">Overall Recommendation (Ticked as per Examiner response)</div>
                    ${[
                        "The thesis in its present form is commended for the award of the Ph.D. degree.",
                        "The thesis is commended for the award of the Ph.D. degree. Suggestions for improvement may be considered at the viva voce. Revised thesis need not be sent to me.",
                        "The thesis should be revised. I would like to see the revised thesis before I give further recommendations.",
                        "The thesis is not acceptable for the award of the Ph.D. degree."
                    ].map((opt, i) => `
                        <div class="recommendation-row">
                            <div class="checkbox ${activeReportData.recommendation === (i + 1) ? 'checked' : ''}">${activeReportData.recommendation === (i + 1) ? '&#10003;' : ''}</div>
                            <div style="flex:1; font-size:13px; ${activeReportData.recommendation === (i + 1) ? 'font-weight:700;' : ''}">${opt}</div>
                        </div>
                    `).join('')}
                </div>

                <div class="section">
                    <div class="section-title">Best PhD Thesis Nomination</div>
                    <div style="display:flex; gap:40px;">
                        <div class="recommendation-row">
                            <div class="checkbox ${activeReportData.is_best_thesis_nominated ? 'checked' : ''}">${activeReportData.is_best_thesis_nominated ? '&#10003;' : ''}</div>
                            <div style="font-size:13px; ${activeReportData.is_best_thesis_nominated ? 'font-weight:700;' : ''}">YES</div>
                        </div>
                        <div class="recommendation-row">
                            <div class="checkbox ${!activeReportData.is_best_thesis_nominated ? 'checked' : ''}">${!activeReportData.is_best_thesis_nominated ? '&#10003;' : ''}</div>
                            <div style="font-size:13px; ${!activeReportData.is_best_thesis_nominated ? 'font-weight:700;' : ''}">NO</div>
                        </div>
                    </div>
                    ${activeReportData.best_thesis_justification ? `<div style="margin-top:10px; font-size:12px; color:#475569;">Justification: ${activeReportData.best_thesis_justification}</div>` : ''}
                </div>

                <div class="section">
                    <div class="section-title">Detailed Evaluation Report</div>
                    <div class="content-box">${activeReportData.detailed_report}</div>
                </div>

                <div class="doc-footer">
                    <div>Date of Submission: ${new Date(activeReportData.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</div>
                    <div style="margin-top:5px;">* This is a system-authenticated digital report. No physical signature is required.</div>
                </div>
            </div>
        </body>
        </html>
    `);
    printWindow.document.close();
}

function addExaminerRow(containerId, nameClass, emailClass) {
    const container = document.getElementById(containerId);
    if (!container) return;

    const div = document.createElement('div');
    div.className = 'grid-2';
    div.style.marginBottom = '0.75rem';
    div.innerHTML = `
        <input type="text" placeholder="Full Name" class="${nameClass}" style="padding:0.6rem">
        <div style="display:flex; gap:0.5rem">
            <input type="email" placeholder="Email Address" class="${emailClass}" style="padding:0.6rem; flex:1">
            <button class="btn" style="padding:0.5rem; background:rgba(255,0,0,0.1); color:var(--error); border:none" onclick="this.parentElement.parentElement.remove()">
                <i class="fas fa-trash"></i>
            </button>
        </div>
    `;
    container.appendChild(div);
}

function injectGlobalModals() {
    if (document.getElementById('uploadModal')) return; // Already injected

    const div = document.createElement('div');
    div.innerHTML = `
        <!-- Upload Modal -->
        <div id="uploadModal" class="modal-overlay">
            <div class="modal">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:1rem;">
                    <h3>Upload Student List</h3>
                    <button class="close-btn" onclick="closeModal('uploadModal')">&times;</button>
                </div>
                <p style="color:var(--text-muted); margin-bottom:1rem">Select your .xlsx or .csv file containing examiner details.</p>
                <div style="margin-bottom: 1.5rem;">
                    <a href="sample_template.csv" download class="btn" style="background: rgba(255,255,255,0.05); border: 1px solid var(--border); color: var(--accent); text-decoration: none;">
                        <i class="fas fa-download"></i>&nbsp; Download Sample Template (.csv)
                    </a>
                </div>
                <input type="file" id="excelFileInput" accept=".xlsx,.xls,.csv">
                <div style="margin-top:2rem; display:flex; gap:1rem; justify-content:flex-end">
                    <button class="btn" style="background:rgba(255,255,255,0.05)" onclick="closeModal('uploadModal')">Cancel</button>
                    <button class="btn btn-primary" onclick="handleUpload()">Upload</button>
                </div>
            </div>
        </div>

        <!-- Add Student Modal -->
        <div id="addStudentModal" class="modal-overlay" onclick="if(event.target === this) closeModal('addStudentModal')">
            <div class="modal" style="width: 1100px !important; max-width: 95vw; max-height: 90vh; overflow-y: auto;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2rem; border-bottom: 1px solid var(--border); padding-bottom: 1rem;">
                    <h3 style="font-size:1.75rem"><i class="fas fa-user-plus" style="color:var(--accent)"></i>&nbsp; Add New PhD Student</h3>
                    <button class="close-btn" onclick="closeModal('addStudentModal')">&times;</button>
                </div>

                <div style="display: grid; grid-template-columns: 450px 1fr; gap: 2.5rem;">
                    <!-- Left: Student Details -->
                    <div>
                        <div class="modal-section" style="background: rgba(255,255,255,0.015); border: 1px solid var(--border);">
                            <h4 style="color:var(--text-main); margin-bottom:1.5rem"><i class="fas fa-id-card"></i> Core Information</h4>
                            <div class="form-group">
                                <label>Full Name</label>
                                <input type="text" id="manualName" placeholder="Enter student's full name">
                            </div>
                            <div class="form-group">
                                <label>Thesis Title</label>
                                <textarea id="manualThesisTitle" placeholder="The Complete Title of the PhD Thesis"></textarea>
                            </div>
                            <div class="grid-2">
                                <div class="form-group">
                                    <label>Roll Number / ID</label>
                                    <input type="text" id="manualRoll" placeholder="e.g. 21010101">
                                </div>
                                <div class="form-group">
                                    <label>Department</label>
                                    <input type="text" id="manualDept" placeholder="e.g. CSE">
                                </div>
                            </div>
                            <div class="grid-2" style="margin-top: 0.5rem">
                                <div class="form-group">
                                    <label>Thesis Submission Date</label>
                                    <input type="date" id="manualThesisDate">
                                </div>
                                <div class="form-group">
                                    <label>Synopsis Seminar Date</label>
                                    <input type="date" id="manualSynopsisDate">
                                </div>
                            </div>
                        </div>

                        <div class="modal-section" style="margin-top: 1.5rem">
                            <h4 style="color:var(--text-main); margin-bottom:1.5rem"><i class="fas fa-chart-bar"></i> Research Output</h4>
                            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;">
                                <div class="form-group">
                                    <label style="font-size: 0.7rem;">Refereed Conf. (Pub)</label>
                                    <input type="number" id="manualConfRef" value="0" min="0">
                                </div>
                                <div class="form-group">
                                    <label style="font-size: 0.7rem;">Refereed Journals (Pub)</label>
                                    <input type="number" id="manualJourRef" value="0" min="0">
                                </div>
                                <div class="form-group">
                                    <label style="font-size: 0.7rem;">Conf. (Sub)</label>
                                    <input type="number" id="manualConfSub" value="0" min="0">
                                </div>
                                <div class="form-group">
                                    <label style="font-size: 0.7rem;">Journals (Sub)</label>
                                    <input type="number" id="manualJourSub" value="0" min="0">
                                </div>
                                <div class="form-group">
                                    <label style="font-size: 0.7rem;">Patents Filed</label>
                                    <input type="number" id="manualPatentsFiled" value="0" min="0">
                                </div>
                                <div class="form-group">
                                    <label style="font-size: 0.7rem;">Patents Granted</label>
                                    <input type="number" id="manualPatentsGranted" value="0" min="0">
                                </div>
                            </div>
                        </div>

                        <div class="modal-section" style="margin-top: 1.5rem; background: rgba(139, 92, 246, 0.05);">
                            <h4 style="color:var(--accent); margin-bottom:1.5rem"><i class="fas fa-file-pdf"></i> Documents</h4>
                             <div class="form-group">
                                <label style="font-size: 0.7rem;">Thesis</label>
                                <input type="file" id="manualThesisFile" accept=".pdf">
                            </div>
                            <div class="form-group">
                                <label style="font-size: 0.7rem;">Synopsis</label>
                                <input type="file" id="manualSynopsisFile" accept=".pdf">
                            </div>
                            <div class="form-group">
                                <label style="font-size: 0.7rem;">Plagiarism Report</label>
                                <input type="file" id="manualPlagiarismFile" accept=".pdf">
                            </div>
                        </div>
                    </div>

                    <!-- Right: Examiner Lists -->
                    <div style="display: flex; flex-direction: column; gap: 1.5rem;">
                        <div class="modal-section" style="flex:1">
                            <h4 style="color:var(--success); margin-bottom:1rem"><i class="fas fa-flag"></i> Proposed Indian Examiners</h4>
                            <p style="font-size:0.75rem; color:var(--text-muted); margin-bottom:1rem">Add up to 4 examiners from Indian institutions.</p>
                            <div id="indianList" style="display:flex; flex-direction:column; gap:0.75rem; margin-bottom:1rem">
                                <div class="grid-2">
                                    <input type="text" placeholder="Full Name" class="indian-name" style="padding:0.6rem">
                                    <input type="email" placeholder="Email Address" class="indian-email" style="padding:0.6rem">
                                </div>
                            </div>
                            <button class="btn" style="width:100%; background:rgba(16, 185, 129, 0.1); color:var(--success); border:1px dashed var(--success)" onclick="addExaminerRow('indianList', 'indian-name', 'indian-email')">
                                <i class="fas fa-plus-circle"></i>&nbsp; Add Another Indian Examiner
                            </button>
                        </div>

                        <div class="modal-section" style="flex:1">
                            <h4 style="color:var(--primary); margin-bottom:1rem"><i class="fas fa-globe"></i> Proposed Foreign Examiners</h4>
                            <p style="font-size:0.75rem; color:var(--text-muted); margin-bottom:1rem">Add examiners from international institutions.</p>
                            <div id="foreignList" style="display:flex; flex-direction:column; gap:0.75rem; margin-bottom:1rem">
                                <div class="grid-2">
                                    <input type="text" placeholder="Full Name" class="foreign-name" style="padding:0.6rem">
                                    <input type="email" placeholder="Email Address" class="foreign-email" style="padding:0.6rem">
                                </div>
                            </div>
                            <button class="btn" style="width:100%; background:rgba(79, 70, 229, 0.1); color:var(--primary); border:1px dashed var(--primary)" onclick="addExaminerRow('foreignList', 'foreign-name', 'foreign-email')">
                                <i class="fas fa-plus-circle"></i>&nbsp; Add Another Foreign Examiner
                            </button>
                        </div>
                    </div>
                </div>

                <div style="margin-top:2.5rem; display:flex; gap:1.5rem; justify-content:flex-end; border-top: 1px solid var(--border); padding-top: 1.5rem;">
                    <button class="btn" style="background:rgba(255,255,255,0.15); border:1px solid rgba(255,255,255,0.2); padding: 0.75rem 2rem; color:white" onclick="closeModal('addStudentModal')">Cancel</button>
                    <button class="btn btn-primary" style="padding:0.75rem 3rem; font-weight:700" onclick="handleManualSave()">Save PhD Student & Initialize Process</button>
                </div>
            </div>
        </div>

        <!-- Examiner Modal -->
        <div id="examinerModal" class="modal-overlay" onclick="if(event.target === this) closeModal('examinerModal')">
            <div class="modal" style="width: 1150px;">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:1rem;">
                    <div>
                        <h2 id="modalStudentName" style="margin-bottom: 0.2rem;"></h2>
                        <div id="modalLinkedSender" style="font-size: 0.85rem; color: var(--accent); font-weight: 500;"></div>
                    </div>
                    <button class="close-btn" onclick="closeModal('examinerModal')">&times;</button>
                </div>
                <div id="examinerListContainer" style="margin-top:1rem"></div>
            </div>
        </div>

        <!-- Edit Student Modal -->
        <div id="editStudentModal" class="modal-overlay" onclick="if(event.target === this) closeModal('editStudentModal')">
            <div class="modal" style="width: 1100px !important; max-width: 95vw; max-height: 90vh; overflow-y: auto;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2rem; border-bottom: 1px solid var(--border); padding-bottom: 1rem;">
                    <h3 style="font-size:1.75rem"><i class="fas fa-user-edit" style="color:var(--warning)"></i>&nbsp; Edit Student Details</h3>
                    <button class="close-btn" onclick="closeModal('editStudentModal')">&times;</button>
                </div>

                <div style="display: grid; grid-template-columns: 450px 1fr; gap: 2.5rem;">
                    <!-- Left: Details & Documents -->
                    <div>
                        <div class="modal-section">
                            <h4 style="color:var(--text-main); margin-bottom:1.5rem"><i class="fas fa-id-card"></i> Core Information</h4>
                            <div class="form-group">
                                <label>Full Name</label>
                                <input type="text" id="editName" placeholder="Full Name">
                            </div>
                            <div class="form-group">
                                <label>Thesis Title</label>
                                <textarea id="editThesisTitle" placeholder="The Complete Title of the PhD Thesis"></textarea>
                            </div>
                            <div class="grid-2">
                                <div class="form-group">
                                    <label>Roll Number</label>
                                    <input type="text" id="editRoll" placeholder="Roll Number">
                                </div>
                                <div class="form-group">
                                    <label>Department</label>
                                    <input type="text" id="editDept" placeholder="Department">
                                </div>
                            </div>
                            <div class="grid-2" style="margin-top:0.5rem">
                                <div class="form-group">
                                    <label>Thesis Submission Date</label>
                                    <input type="date" id="editThesisDate">
                                </div>
                                <div class="form-group">
                                    <label>Synopsis Seminar Date</label>
                                    <input type="date" id="editSynopsisDate">
                                </div>
                            </div>
                        </div>

                        <div class="modal-section" style="margin-top:1.5rem">
                             <h4 style="color:var(--text-main); margin-bottom:1.5rem"><i class="fas fa-chart-bar"></i> Research Output</h4>
                             <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;">
                                <div class="form-group">
                                    <label style="font-size: 0.7rem;">Conf. (Pub)</label>
                                    <input type="number" id="editConfRef" value="0">
                                </div>
                                <div class="form-group">
                                    <label style="font-size: 0.7rem;">Journals (Pub)</label>
                                    <input type="number" id="editJourRef" value="0">
                                </div>
                                <div class="form-group">
                                    <label style="font-size: 0.7rem;">Conf. (Sub)</label>
                                    <input type="number" id="editConfSub" value="0">
                                </div>
                                <div class="form-group">
                                    <label style="font-size: 0.7rem;">Journals (Sub)</label>
                                    <input type="number" id="editJourSub" value="0">
                                </div>
                                <div class="form-group">
                                    <label style="font-size: 0.7rem;">Patents Filed</label>
                                    <input type="number" id="editPatentsFiled" value="0">
                                </div>
                                <div class="form-group">
                                    <label style="font-size: 0.7rem;">Patents Granted</label>
                                    <input type="number" id="editPatentsGranted" value="0">
                                </div>
                            </div>
                        </div>

                        <div class="modal-section" style="margin-top:1.5rem; background: rgba(139, 92, 246, 0.05);">
                            <h4 style="color:var(--accent); margin-bottom:1.5rem"><i class="fas fa-file-pdf"></i> Attached Documents</h4>
                            <div class="form-group">
                                <label style="font-size: 0.7rem;">Thesis</label>
                                <div style="display:flex; gap:0.5rem">
                                    <input type="file" id="editThesisFile" accept=".pdf" style="flex:1">
                                    <span id="thesisFileStatus" style="font-size:0.7rem; color:var(--success); align-self:center"></span>
                                </div>
                            </div>
                            <div class="form-group">
                                <label style="font-size: 0.7rem;">Synopsis</label>
                                <div style="display:flex; gap:0.5rem">
                                    <input type="file" id="editSynopsisFile" accept=".pdf" style="flex:1">
                                    <span id="synopsisFileStatus" style="font-size:0.7rem; color:var(--success); align-self:center"></span>
                                </div>
                            </div>
                            <div class="form-group">
                                <label style="font-size: 0.7rem;">Plagiarism Report</label>
                                <div style="display:flex; gap:0.5rem">
                                    <input type="file" id="editPlagiarismFile" accept=".pdf" style="flex:1">
                                    <span id="plagiarismFileStatus" style="font-size:0.7rem; color:var(--success); align-self:center"></span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- Right: Add More Examiners -->
                    <div style="display: flex; flex-direction: column; gap: 1.5rem;">
                        <div class="modal-section" style="flex:1; border-color: rgba(16, 185, 129, 0.2)">
                            <h4 style="color:var(--success); margin-bottom:1rem"><i class="fas fa-flag"></i> Indian Examiners</h4>
                            
                            <!-- Existing List -->
                            <div style="margin-bottom: 1.5rem;">
                                <label style="font-size:0.7rem; color:var(--text-muted); text-transform:uppercase; letter-spacing:0.05em; display:block; margin-bottom:0.5rem">Existing Examiners</label>
                                <div id="existingIndianList"></div>
                            </div>

                            <!-- Add New -->
                            <div id="editIndianList" style="display:flex; flex-direction:column; gap:0.75rem; margin-bottom:1rem">
                                <!-- Dynamic rows -->
                            </div>
                            <button class="btn" style="width:100%; background:rgba(16, 185, 129, 0.1); color:var(--success); border:1px dashed var(--success)" onclick="window.addExaminerRow('editIndianList', 'new-indian-name', 'new-indian-email')">
                                <i class="fas fa-plus"></i>&nbsp; Add New Indian Examiner
                            </button>
                        </div>

                        <div class="modal-section" style="flex:1; border-color: rgba(79, 70, 229, 0.2)">
                            <h4 style="color:var(--primary); margin-bottom:1rem"><i class="fas fa-globe"></i> Foreign Examiners</h4>
                            
                            <!-- Existing List -->
                            <div style="margin-bottom: 1.5rem;">
                                <label style="font-size:0.7rem; color:var(--text-muted); text-transform:uppercase; letter-spacing:0.05em; display:block; margin-bottom:0.5rem">Existing Examiners</label>
                                <div id="existingForeignList"></div>
                            </div>

                            <!-- Add New -->
                            <div id="editForeignList" style="display:flex; flex-direction:column; gap:0.75rem; margin-bottom:1rem">
                                <!-- Dynamic rows -->
                            </div>
                            <button class="btn" style="width:100%; background:rgba(79, 70, 229, 0.1); color:var(--primary); border:1px dashed var(--primary)" onclick="window.addExaminerRow('editForeignList', 'new-foreign-name', 'new-foreign-email')">
                                <i class="fas fa-plus"></i>&nbsp; Add New Foreign Examiner
                            </button>
                        </div>
                    </div>
                </div>

                <div style="margin-top:2.5rem; display:flex; gap:1.5rem; justify-content:flex-end; border-top: 1px solid var(--border); padding-top: 1.5rem;">
                    <button class="btn" style="background:rgba(255,255,255,0.15); border:1px solid rgba(255,255,255,0.2); padding: 0.75rem 2rem; color:white" onclick="closeModal('editStudentModal')">Cancel</button>
                    <button class="btn btn-primary" style="padding:0.75rem 3rem; font-weight:700" onclick="updateStudent()">Update Info & Add Examiners</button>
                </div>
            </div>
        </div>

        <!-- Confirm Modal -->
        <div id="confirmModal" class="modal-overlay">
            <div class="modal" style="width: 440px; text-align: center; padding: 2.5rem; border: 1px solid rgba(239, 68, 68, 0.2); box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);">
                <div id="confirmIcon" style="background: rgba(239, 68, 68, 0.1); color: #ef4444; width: 80px; height: 80px; border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 1.5rem auto; font-size: 2.5rem; border: 1px solid rgba(239, 68, 68, 0.2);">
                    <i class="fas fa-exclamation-triangle"></i>
                </div>
                <h3 id="confirmTitle" style="font-size: 1.5rem; margin-bottom: 0.75rem; color: #f9fafb;">Confirm Action</h3>
                <p id="confirmMessage" style="color: var(--text-muted); line-height: 1.6; margin-bottom: 2rem; font-size: 0.95rem;">Are you sure you want to proceed?</p>
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;">
                    <button class="btn" style="background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.1); color: white; padding: 0.8rem;" onclick="handleConfirm(false)">Cancel</button>
                    <button id="confirmConfirmBtn" class="btn btn-primary" style="background: #ef4444; padding: 0.8rem; font-weight: 700; box-shadow: 0 4px 14px 0 rgba(239, 68, 68, 0.39);" onclick="handleConfirm(true)">Delete Permanently</button>
                </div>
            </div>
        </div>

        <!-- Report Modal -->
        <div id="reportModal" class="modal-overlay" onclick="if(event.target === this) closeModal('reportModal')">
            <div class="modal" style="width: 800px; max-height: 90vh; overflow-y: auto;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2rem; border-bottom: 1px solid var(--border); padding-bottom: 1rem;">
                    <h3><i class="fas fa-file-contract" style="color:var(--success)"></i>&nbsp; Examiner Evaluation Report</h3>
                    <div style="display:flex; gap:1rem;">
                        <button class="btn" style="background:var(--primary); padding:0.5rem 1rem" onclick="printReport()">
                            <i class="fas fa-file-contract"></i>&nbsp; Preview Official Report
                        </button>
                        <button class="close-btn" onclick="closeModal('reportModal')">&times;</button>
                    </div>
                </div>
                <div id="reportContent" style="display: flex; flex-direction: column; gap: 2rem;">
                    <!-- Content will be injected here -->
                </div>
            </div>
        </div>

        <!-- View Student Details Modal -->
        <div id="viewStudentModal" class="modal-overlay" onclick="if(event.target === this) closeModal('viewStudentModal')">
            <div class="modal" style="width: 1000px; max-height: 90vh; overflow-y: auto;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2rem; border-bottom: 1px solid var(--border); padding-bottom: 1rem;">
                    <h3 style="font-size:1.75rem"><i class="fas fa-id-card-alt" style="color:var(--primary)"></i>&nbsp; Student Dossier</h3>
                    <button class="close-btn" onclick="closeModal('viewStudentModal')">&times;</button>
                </div>

                <div id="viewStudentContent">
                    <!-- Populated by JS -->
                </div>

                <div style="margin-top:2rem; display:flex; gap:1rem; justify-content:flex-end;">
                    <button class="btn" style="background:rgba(255,255,255,0.15); border:1px solid rgba(255,255,255,0.2); padding:0.6rem 2.5rem; color:white; font-weight: 600;" onclick="closeModal('viewStudentModal')">CLOSE</button>
                    <button class="btn btn-primary" id="viewEditBridgeBtn" style="padding:0.6rem 2.5rem">Edit Record</button>
                </div>
            </div>
        </div>
    `;
    document.body.appendChild(div);
}

function showToast(message, type = 'success') {
    let container = document.getElementById('toastContainer');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toastContainer';
        container.style = `
            position: fixed;
            top: 2rem;
            right: 2rem;
            display: flex;
            flex-direction: column;
            gap: 0.75rem;
            z-index: 9999;
        `;
        document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    const bgColor = type === 'success' ? '#10b981' : '#ef4444';
    const icon = type === 'success' ? 'fa-check-circle' : 'fa-exclamation-circle';

    toast.style = `
        background: ${bgColor};
        color: white;
        padding: 1rem 1.5rem;
        border-radius: 0.5rem;
        box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05);
        display: flex;
        align-items: center;
        gap: 0.75rem;
        min-width: 250px;
        transform: translateX(120%);
        transition: transform 0.3s cubic-bezier(0.68, -0.55, 0.265, 1.55);
        font-weight: 600;
    `;

    toast.innerHTML = `
        <i class="fas ${icon}"></i>
        <span style="flex: 1">${message}</span>
    `;

    container.appendChild(toast);

    // Trigger animation
    setTimeout(() => {
        toast.style.transform = 'translateX(0)';
    }, 10);

    // Remove after 3 seconds
    setTimeout(() => {
        toast.style.transform = 'translateX(120%)';
        setTimeout(() => {
            toast.remove();
            if (container.children.length === 0) container.remove();
        }, 300);
    }, 3000);
}
