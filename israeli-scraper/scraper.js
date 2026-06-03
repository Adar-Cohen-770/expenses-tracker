const { createScraper } = require('israeli-bank-scrapers');

async function scrapeAccount(companyId, credentials) {
  try {
    const options = {
      companyId,
      startDate: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000), // Last 90 days
      combineInstallments: false,
      showBrowser: false,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
        '--disable-software-rasterizer',
        '--no-zygote',
        '--single-process',
      ],
    };

    const scraper = createScraper(options);
    const scrapeResult = await scraper.scrape(credentials);

    if (scrapeResult.success) {
      return {
        success: true,
        accounts: scrapeResult.accounts,
      };
    } else {
      return {
        success: false,
        errorType: scrapeResult.errorType,
        errorMessage: scrapeResult.errorMessage || 'Unknown error',
      };
    }
  } catch (error) {
    return {
      success: false,
      errorType: 'EXCEPTION',
      errorMessage: error.message,
    };
  }
}

// Read credentials from stdin (more secure than argv)
let stdinData = '';
process.stdin.on('data', (chunk) => {
  stdinData += chunk;
});

process.stdin.on('end', () => {
  try {
    const { companyId, username, password } = JSON.parse(stdinData);

    if (!companyId || !username || !password) {
      console.log(JSON.stringify({ success: false, errorMessage: 'Missing credentials' }));
      process.exit(1);
    }

    scrapeAccount(companyId, { username, password })
      .then((result) => {
        console.log(JSON.stringify(result));
        process.exit(0);
      })
      .catch((error) => {
        console.log(JSON.stringify({ success: false, errorMessage: error.message }));
        process.exit(1);
      });
  } catch (e) {
    console.log(JSON.stringify({ success: false, errorMessage: `Invalid input: ${e.message}` }));
    process.exit(1);
  }
});
