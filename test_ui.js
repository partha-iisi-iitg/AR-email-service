const puppeteer = require('puppeteer');

(async () => {
    try {
        const browser = await puppeteer.launch({ 
            headless: true,
            args: ['--no-sandbox', '--disable-setuid-sandbox']
        });
        const page = await browser.newPage();
        
        // Setup console tracking
        page.on('console', msg => console.log('PAGE LOG:', msg.text()));
        page.on('pageerror', error => console.log('PAGE ERROR:', error.message));
        page.on('response', response => {
            if (response.url().includes('/api/'))
                console.log('API RESPONSE:', response.url(), response.status());
        });

        // Set auth cookie because we are directly hitting the UI
        await page.setCookie({
            name: 'admin_user',
            value: 'admin', // assuming ADMIN_USER is admin
            domain: 'localhost',
            path: '/'
        });

        await page.goto('http://localhost:8000/examiners.html', { waitUntil: 'networkidle0' });
        
        await browser.close();
    } catch(e) {}
})();
