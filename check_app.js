const fs = require('fs');
try {
    const code = fs.readFileSync('static/app.js', 'utf8');
    // Basic syntax check using the Function constructor
    new Function(code);
    console.log("No basic syntax errors");
} catch(e) {
    console.log("SYNTAX ERROR:", e.message);
}
