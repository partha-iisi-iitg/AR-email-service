const API_BASE = '/api/admin';
let allStudents = [];
let filteredStudents = [];
let currentPage = 1;
let pageSize = 10;
let systemRequirements = { indian: 1, foreign: 1 };
let sortColumn = 'name';
let sortOrder = 'asc';
let currentDashboardTab = 'all';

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
        const indianAcks = s.examiners.filter(ex => ex.is_indian && ex.status === 'acknowledged').length;
        const foreignAcks = s.examiners.filter(ex => !ex.is_indian && ex.status === 'acknowledged').length;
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
        const iA = s.examiners.filter(ex => ex.is_indian && ex.status === 'acknowledged').length;
        const fA = s.examiners.filter(ex => !ex.is_indian && ex.status === 'acknowledged').length;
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
            // Count acknowledgments for sorting
            valA = a.examiners.filter(ex => (column === 'indian' ? ex.is_indian : !ex.is_indian) && ex.status === 'acknowledged').length;
            valB = b.examiners.filter(ex => (column === 'indian' ? ex.is_indian : !ex.is_indian) && ex.status === 'acknowledged').length;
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

    const dateEl = document.getElementById('currentDate');
    if (dateEl) {
        dateEl.innerText = new Date().toLocaleDateString('en-IN', { dateStyle: 'long' });
    }
});

function renderSidebar(activePage) {
    const container = document.getElementById('sidebarNav');
    if (!container) return;

    container.innerHTML = `
        <ul>
            <li><a href="index.html" class="${activePage === 'dashboard' ? 'active' : ''}"><i class="fas fa-home"></i>&nbsp; Dashboard</a></li>
            <li>
                <a href="notifications.html" class="${activePage === 'notifications' ? 'active' : ''}" style="display:flex; justify-content:space-between; align-items:center">
                    <span><i class="fas fa-bell"></i>&nbsp; Notifications</span>
                    <span id="navBadge" class="badge" style="background:#e11d48; padding:2px 8px; border-radius:10px; font-size:0.7rem; display:none">0</span>
                </a>
            <li>
            <li>
                <details class="nav-details" ${activePage === 'dashboard' ? 'open' : ''}>
                    <summary><i class="fas fa-user-graduate"></i>&nbsp; Manage Students</summary>
                    <ul class="sub-nav">
                        <li><a href="#" onclick="showModal('addStudentModal')"><i class="fas fa-plus-circle"></i> Add Student</a></li>
                        <li><a href="students.html" class="${activePage === 'students' ? 'active' : ''}"><i class="fas fa-users-cog"></i> Edit/Delete</a></li>
                        <li><a href="#" onclick="showModal('uploadModal')"><i class="fas fa-file-upload"></i> Upload Excel</a></li>
                    </ul>
                </details>
            </li>
            <li><a href="accounts.html" class="${activePage === 'accounts' ? 'active' : ''}"><i class="fas fa-envelope-open-text"></i>&nbsp; Email Accounts</a></li>
            
                <a href="#" onclick="logoutUser()" style="color:var(--danger)">
                    <span><i class="fas fa-sign-out-alt"></i>&nbsp; Logout</span>
                </a>
            </li>
        </ul>
    `;
}

async function logoutUser() {
    if (!confirm("Are you sure you want to logout?")) return;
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

function showModal(id) {
    document.getElementById(id).style.display = 'flex';
    if (id === 'accountModal') loadAccountsList();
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

        document.getElementById('statActive').innerText = active;
        document.getElementById('statAcknowledged').innerText = ack;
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

        const indianAcks = s.examiners.filter(ex => ex.is_indian && ex.status === 'acknowledged').length;
        const foreignAcks = s.examiners.filter(ex => !ex.is_indian && ex.status === 'acknowledged').length;
        const isComplete = (indianAcks >= systemRequirements.indian) && (foreignAcks >= systemRequirements.foreign);

        if (isComplete) tr.classList.add('row-complete');

        const indianStatus = summarizeExaminers(s.examiners.filter(ex => ex.is_indian));
        const foreignStatus = summarizeExaminers(s.examiners.filter(ex => !ex.is_indian));

        tr.innerHTML = `
            <td>${start + index + 1}</td>
            <td>
                <div style="display:flex; align-items:center; gap:8px">
                    <div>
                        <div style="font-weight:600">${s.name} ${isComplete ? '<i class="fas fa-check-circle" style="color:var(--success)"></i>' : ''}</div>
                        <div style="font-size:0.75rem; color:var(--text-muted)">${s.roll_no}</div>
                    </div>
                    ${isComplete ? '<span class="badge" style="background:var(--success); color:white; font-size:0.6rem">COMPLETE</span>' : ''}
                </div>
            </td>
            <td>${s.department}</td>
            <td>${indianStatus}</td>
            <td>${foreignStatus}</td>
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
    return examiners.map(ex => `<span class="badge badge-${ex.status}" title="${ex.email}">${ex.status}</span>`).join(' ');
}

// Custom Modal Confirmation
let confirmPromise = null;

function showConfirm(title, message) {
    document.getElementById('confirmTitle').innerText = title;
    document.getElementById('confirmMessage').innerHTML = message;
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
        alert(data.message);
        closeModal('uploadModal');
        loadStudents();
    } catch (e) {
        alert("Upload failed");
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
        alert("Account added successfully");
        document.getElementById('accEmail').value = '';
        document.getElementById('accPass').value = '';
        loadAccountsList();
    } catch (e) {
        alert("Failed to add account");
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
    if (!confirm("Are you sure you want to remove this account?")) return;

    try {
        const res = await fetch(`${API_BASE}/accounts/${id}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Server returned ' + res.status);
        loadAccountsList();
    } catch (e) {
        alert("Failed to delete account. Ensure the backend server was restarted to apply new changes.");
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
let activeStudentForModal = null;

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

        tr.innerHTML = `
            <td style="text-align:left; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
                <div style="font-weight:600" title="${ex.name}">${ex.name}</div>
                <div style="font-size:0.75rem; color:var(--text-muted)" title="${ex.email}">${ex.email} (${ex.country})</div>
            </td>
            <td style="text-align:left;">${ex.priority}</td>
            <td style="text-align:left;"><span class="badge badge-${ex.status}">${ex.status}</span></td>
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
                ` : '<span style="font-size:0.8rem; color:var(--text-muted)">Process Finished</span>'}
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

    if (!accountId) return alert("No sender account available.");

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
            alert("Email sent manually!");
            closeModal('examinerModal');
            loadStudents();
        } else {
            alert("Failed: " + data.detail);
        }
    } catch (e) {
        alert("Error triggering email");
    }
}

async function handleManualSave() {
    const data = {
        student_name: document.getElementById('manualName').value,
        student_id: document.getElementById('manualID').value,
        department: document.getElementById('manualDept').value,
        examiners: []
    };

    if (!data.student_name || !data.student_id) return alert("Student Name and ID are required");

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
        alert("Student added successfully!");
        closeModal('addStudentModal');
        loadStudents();
    } catch (e) {
        alert("Failed to save student");
    }
}

async function loadStudentsForManagement() {
    try {
        const res = await fetch(`${API_BASE}/students`);
        const students = await res.json();
        const tbody = document.querySelector('#manageStudentTable tbody');
        if (!tbody) return; // Might not be on the management page

        tbody.innerHTML = '';

        students.forEach(s => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td style="font-weight:600; color:var(--text-muted)">${s.roll_no}</td>
                <td style="font-weight:600">${s.name}</td>
                <td>${s.department}</td>
                <td>
                    <button class="btn" style="background: rgba(245, 158, 11, 0.1); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.2); margin-right: 0.75rem;" 
                            onclick="openEditStudentModal(${s.id}, '${s.roll_no}', '${s.name.replace(/'/g, "\\'")}', '${s.department.replace(/'/g, "\\'")}')">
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
    } catch (e) {
        console.error("Failed to load students for management", e);
    }
}

let activeEditStudentId = null;

function openEditStudentModal(id, roll, name, dept) {
    activeEditStudentId = id;
    document.getElementById('editRoll').value = roll;
    document.getElementById('editName').value = name;
    document.getElementById('editDept').value = dept;
    showModal('editStudentModal');
}

async function updateStudent() {
    const roll = document.getElementById('editRoll').value;
    const name = document.getElementById('editName').value;
    const dept = document.getElementById('editDept').value;

    try {
        const res = await fetch(`${API_BASE}/students/${activeEditStudentId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ roll_no: roll, name: name, department: dept })
        });

        if (res.ok) {
            alert("Student info updated successfully!");
            closeModal('editStudentModal');
            loadStudentsForManagement();
        } else {
            alert("Failed to update student info");
        }
    } catch (e) {
        console.error(e);
        alert("Network error.");
    }
}

async function deleteStudent(id) {
    if (!confirm("Are you sure you want to completely delete this student and all their examiner data? This cannot be undone.")) return;

    try {
        const res = await fetch(`${API_BASE}/students/${id}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Server returned ' + res.status);
        alert("Student deleted successfully.");
        loadStudentsForManagement();
    } catch (e) {
        alert("Failed to delete student. Ensure the backend server was restarted to apply new changes.");
        console.error(e);
    }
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
            <div class="modal" style="width: 850px; max-height: 90vh; overflow-y: auto;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.5rem">
                    <h3 style="font-size:1.5rem">Add New PhD Student</h3>
                    <button class="close-btn" onclick="closeModal('addStudentModal')">&times;</button>
                </div>

                <div class="modal-section">
                    <h4><i class="fas fa-user-graduate"></i> Student Information</h4>
                    <div class="form-group" style="margin-bottom: 1rem">
                        <label>Full Name</label>
                        <input type="text" id="manualName" placeholder="Enter student's full name">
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
                </div>

                <div class="modal-section">
                    <h4><i class="fas fa-flag"></i> Indian Examiners (Max 4)</h4>
                    <div id="indianList">
                        <div class="grid-2" style="margin-bottom:0.5rem">
                            <input type="text" placeholder="Name" class="indian-name">
                            <input type="email" placeholder="Email" class="indian-email">
                        </div>
                        <div class="grid-2" style="margin-bottom:0.5rem">
                            <input type="text" placeholder="Name" class="indian-name">
                            <input type="email" placeholder="Email" class="indian-email">
                        </div>
                        <div class="grid-2" style="margin-bottom:0.5rem">
                            <input type="text" placeholder="Name" class="indian-name">
                            <input type="email" placeholder="Email" class="indian-email">
                        </div>
                        <div class="grid-2" style="margin-bottom:0.5rem">
                            <input type="text" placeholder="Name" class="indian-name">
                            <input type="email" placeholder="Email" class="indian-email">
                        </div>
                    </div>
                </div>

                <div class="modal-section">
                    <h4><i class="fas fa-globe"></i> Foreign Examiners (Max 4)</h4>
                    <div id="foreignList">
                        <div class="grid-2" style="margin-bottom:0.5rem">
                            <input type="text" placeholder="Name" class="foreign-name">
                            <input type="email" placeholder="Email" class="foreign-email">
                        </div>
                        <div class="grid-2" style="margin-bottom:0.5rem">
                            <input type="text" placeholder="Name" class="foreign-name">
                            <input type="email" placeholder="Email" class="foreign-email">
                        </div>
                        <div class="grid-2" style="margin-bottom:0.5rem">
                            <input type="text" placeholder="Name" class="foreign-name">
                            <input type="email" placeholder="Email" class="foreign-email">
                        </div>
                        <div class="grid-2" style="margin-bottom:0.5rem">
                            <input type="text" placeholder="Name" class="foreign-name">
                            <input type="email" placeholder="Email" class="foreign-email">
                        </div>
                    </div>
                </div>

                <div style="margin-top:1.5rem; display:flex; gap:1rem; justify-content:flex-end">
                    <button class="btn" style="background:rgba(255,255,255,0.05)" onclick="closeModal('addStudentModal')">Cancel</button>
                    <button class="btn btn-primary" style="padding:0.75rem 2rem" onclick="handleManualSave()">Save PhD Student</button>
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
    `;
    document.body.appendChild(div);
}

