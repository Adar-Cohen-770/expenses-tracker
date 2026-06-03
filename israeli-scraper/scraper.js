const { createScraper } = require('israeli-bank-scrapers');

async function scrapeAccount(companyId, credentials) {
  try {
    const options = {
      companyId,
      startDate: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000), // Last 90 days
      combineInstallments: false,
      showBrowser: false,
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

// Read from command line args
const args = process.argv.slice(2);
if (args.length < 3) {
  console.error(JSON.stringify({ success: false, errorMessage: 'Missing arguments' }));
  process.exit(1);
}

const companyId = args[0];
const username = args[1];
const password = args[2];

scrapeAccount(companyId, { username, password })
  .then(result => {
    console.log(JSON.stringify(result));
    process.exit(0);
  })
  .catch(error => {
    console.error(JSON.stringify({ success: false, errorMessage: error.message }));
    process.exit(1);
  });
