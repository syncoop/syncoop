const Container = require('@/container');
const accounting = Container.get('accounting');
const fundraising = Container.get('fundraising');

accounting.getAllEntries(new Date(), undefined, 'draft', 'fundraising').then((entries) => {
  entries.forEach(entry => {
    updateEntryState(entry.condo, entry._id, 'confirmed').then(() => {
      return fundraising.getFundraisingByAccountingEntry(entry.condo, entry).then((fr) => {
        return fundraising.generateFundraisingDocument(fr, entry);
      })
    });
  });
});
