const API_BASE = '/api/admin';

document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('currentDate').innerText = new Date().toLocaleDateString('en-IN', { dateStyle: 'long' });
    loadStats();
    loadStudents();
});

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
        document.getElementById('statTotalStudents').innerText = data.total_students;
        
        const active = data.examiner_status.find(s => s.status === 'active')?.count || 0;
        const ack = data.examiner_status.find(s => s.status === 'acknowledged')?.count || 0;
        
        document.getElementById('statActive').innerText = active;
        document.getElementById('statAcknowledged').innerText = ack;
    } catch (e) {
        console.error("Failed to load stats", e);
    }
}

async function loadStudents() {
    try {
        const res = await fetch(`${API_BASE}/students`);
        const students = await res.json();
        const tbody = document.querySelector('#studentTable tbody');
        tbody.innerHTML = '';

        students.forEach(s => {
            const tr = document.createElement('tr');
            
            const indianStatus = summarizeExaminers(s.examiners.filter(ex => ex.is_indian));
            const foreignStatus = summarizeExaminers(s.examiners.filter(ex => !ex.is_indian));

            tr.innerHTML = `
                <td>
                    <div style="font-weight:600">${s.name}</div>
                    <div style="font-size:0.75rem; color:var(--text-muted)">${s.roll_no}</div>
                </td>
                <td>${s.department}</td>
                <td>${indianStatus}</td>
                <td>${foreignStatus}</td>
                <td>
                    <button class="btn" style="background:#334155" onclick="viewDetails(${JSON.stringify(s).replace(/"/g, '&quot;')})">Manage</button>
                </td>
            `;
            tbody.appendChild(tr);
        });
    } catch (e) {
        console.error("Failed to load students", e);
    }
}

function summarizeExaminers(examiners) {
    return examiners.map(ex => `<span class="badge badge-${ex.status}" title="${ex.email}">${ex.status}</span>`).join(' ');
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

async function viewDetails(student) {
    const res = await fetch(`${API_BASE}/accounts`);
    const accounts = await res.json();
    
    const container = document.getElementById('examinerListContainer');
    container.innerHTML = `<h4>${student.name} - Examiners</h4><br>`;
    
    const table = document.createElement('table');
    table.innerHTML = `
        <thead>
            <tr>
                <th>Name/Email</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Sent Count</th>
                <th>Actions</th>
            </tr>
        </thead>
        <tbody></tbody>
    `;
    
    const tbody = table.querySelector('tbody');
    student.examiners.forEach(ex => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>
                <div>${ex.name}</div>
                <div style="font-size:0.75rem">${ex.email} (${ex.country})</div>
            </td>
            <td>${ex.priority}</td>
            <td><span class="badge badge-${ex.status}">${ex.status}</span></td>
            <td>${ex.sent_count}</td>
            <td>
                ${ex.status === 'pending' ? `
                    <select id="acc_select_${ex.id}" style="width:150px; display:inline-block; margin-right:5px">
                        ${accounts.map(a => `<option value="${a.id}">${a.email}</option>`).join('')}
                    </select>
                    <button class="btn btn-primary" onclick="triggerEmail(${ex.id})">Send First Email</button>
                ` : 'System managed'}
            </td>
        `;
        tbody.appendChild(tr);
    });
    
    container.appendChild(table);
    showModal('examinerModal');
}

async function triggerEmail(examinerId) {
    const accountId = document.getElementById(`acc_select_${examinerId}`).value;
    if (!accountId) return alert("Select an account first");

    try {
        const res = await fetch(`${API_BASE}/trigger-first-email?examiner_id=${examinerId}&account_id=${accountId}`, {
            method: 'POST'
        });
        const data = await res.json();
        if (data.status === 'success') {
            alert("Email sent and tracking started!");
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
            const nameVal = indianNames[i].value.trim() || `Indian Examiner ${i+1}`;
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
            const nameVal = foreignNames[i].value.trim() || `Foreign Examiner ${i+1}`;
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
                    <button class="btn" style="background:#334155; margin-right:0.5rem;" onclick="alert('Student edit functionality is coming soon.')"><i class="fas fa-edit"></i> Edit</button>
                    <button class="btn" style="background:var(--danger);" onclick="deleteStudent(${s.id})"><i class="fas fa-trash"></i> Delete</button>
                </td>
            `;
            tbody.appendChild(tr);
        });
    } catch (e) {
        console.error("Failed to load students for management", e);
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

