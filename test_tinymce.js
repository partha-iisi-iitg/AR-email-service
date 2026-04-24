const puppeteer = require('puppeteer');

(async () => {
    try {
        const browser = await puppeteer.launch({ 
            headless: true,
            args: ['--no-sandbox', '--disable-setuid-sandbox']
        });
        const page = await browser.newPage();
        
        // Capture browser console logs
        page.on('console', msg => {
            console.log(`BROWSER CONSOLE: ${msg.type().toUpperCase()}: ${msg.text()}`);
        });
        page.on('pageerror', err => {
            console.log(`BROWSER ERROR: ${err.message}`);
        });

        console.log("Navigating to page...");
        await page.goto('http://localhost:8000', { waitUntil: 'networkidle0' });
        
        console.log("Waiting for app to load...");
        await page.waitForTimeout(1000);
        
        console.log("Clicking Add Student button...");
        // Call the global function to show modal
        await page.evaluate(() => {
            if (typeof showModal === 'function') {
                showModal('addStudentModal');
            } else {
                console.log("showModal function not found on page window!");
            }
        });
        
        console.log("Waiting 1000ms for modal & TinyMCE to load...");
        await page.waitForTimeout(1000);
        
        console.log("Evaluating TinyMCE state...");
        const result = await page.evaluate(() => {
            const hasTinyMCEGlobal = typeof tinymce !== 'undefined';
            const manualInstance = hasTinyMCEGlobal ? tinymce.get('manualThesisTitle') : null;
            const errDivs = document.querySelectorAll('.tox-tinymce');
            
            return {
                tinymceDefined: hasTinyMCEGlobal,
                manualThesisLoaded: !!manualInstance,
                toxDivsFound: errDivs.length,
                textareaVisible: document.getElementById('manualThesisTitle') ? document.getElementById('manualThesisTitle').style.display : 'Not Found'
            };
        });
        console.log("Test Result:", JSON.stringify(result, null, 2));

        await browser.close();
    } catch(e) {
        console.error("Puppeteer Script Error:", e);
    }
})();
