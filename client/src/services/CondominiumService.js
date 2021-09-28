import BaseService from './BaseService'

const API_URL = process.env.VUE_APP_API_BASE + '/condominium/'

class CondominiumService extends BaseService {
  constructor () {
    super(API_URL)
  }

  getCondo (condoid, withRefs = false) {
    return this.api
      .get(API_URL + condoid + '/properties?withRefs=' + withRefs.toString())
      .then(response => {
        return response.data
      })
  }

  updateCondo (condoid, condo) {
    return this.api
      .post(API_URL + condoid + '/properties', condo)
      .then(response => {
        return response.data
      })
  }

  deleteCondo (condoid) {
    return this.api
      .delete(API_URL + condoid)
      .then(response => {
        return response.data
      })
  }

  getEstates (condoid, estatesetid = undefined, principalsOnly = false, owner = undefined) {
    let apiurl
    if (estatesetid) {
      apiurl = API_URL + condoid + '/estateset/' + estatesetid + '/estates'
    } else {
      apiurl = API_URL + condoid + '/estates'
    }
    apiurl += '?withRefs=false'
    if (principalsOnly) {
      apiurl += '&principalsOnly=true'
    }
    if (owner) {
      apiurl += '&owner=' + owner
    }

    return this.api
      .get(apiurl)
      .then(response => {
        return response.data
      })
  }

  getEstatesets (condoid) {
    return this.api
      .get(API_URL + condoid + '/estatesets')
      .then(response => {
        return response.data
      })
  }

  createEstateset (condoid, estateset) {
    return this.api
      .post(API_URL + condoid + '/estateset', estateset)
      .then(response => {
        return response.data
      })
  }

  getEstateset (condoid, estatesetid) {
    return this.api
      .get(API_URL + condoid + '/estateset/' + estatesetid)
      .then(response => {
        return response.data
      })
  }

  updateEstateset (condoid, estatesetid, estateset) {
    return this.api
      .post(API_URL + condoid + '/estateset/' + estatesetid, estateset)
      .then(response => {
        return response.data
      })
  }

  deleteEstateset (condoid, estatesetid) {
    return this.api
      .delete(API_URL + condoid + '/estateset/' + estatesetid)
      .then(response => {
        return response.data
      })
  }

  getEstate (condoid, estateid, withRefs = false) {
    return this.api
      .get(API_URL + condoid + '/estate/' + estateid + '?withRefs=' + withRefs.toString())
      .then(response => {
        return response.data
      })
  }

  createEstate (condoid, estate) {
    return this.api
      .post(API_URL + condoid + '/estate', estate)
      .then(response => {
        return response.data
      })
  }

  updateEstate (condoid, estateid, estate) {
    return this.api
      .post(API_URL + condoid + '/estate/' + estateid, estate)
      .then(response => {
        return response.data
      })
  }

  changeEstateOwner (condoid, estateid, estate) {
    return this.api
      .post(API_URL + condoid + '/estate/' + estateid + '/owner', estate)
      .then(response => {
        return response.data
      })
  }

  deleteEstate (condoid, estateid) {
    return this.api
      .delete(API_URL + condoid + '/estate/' + estateid)
      .then(response => {
        return response.data
      })
  }

  getDocuments (condoid) {
    return this.api
      .get(API_URL + condoid + '/document')
      .then(response => {
        return response.data
      })
  }

  uploadDocument (condoid, formData) {
    return this.api
      .post(API_URL + condoid + '/document/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      })
      .then(response => {
        return response.data
      })
  }

  getDocument (condoid, docid) {
    return this.api
      .get(API_URL + condoid + '/document/' + docid)
      .then(response => {
        return response.data
      })
  }

  downloadDocument (condoid, docid) {
    return this.api
      .get(API_URL + condoid + '/document/' + docid + '/download', {
        responseType: 'arraybuffer'
      })
      .then(response => {
        return response.data
      })
  }

  deleteDocument (condoid, docid) {
    return this.api
      .delete(API_URL + condoid + '/document/' + docid)
      .then(response => {
        return response.data
      })
  }

  getDocumentsCategories (condoid) {
    return this.api
      .get(API_URL + condoid + '/document/categories')
      .then(response => {
        return response.data
      })
  }

  getOwnerDetails (condoid, userid, guestid) {
    if (userid) {
      return this.api
        .get(API_URL + condoid + '/owner/user/' + userid)
        .then(response => {
          return response.data
        })
    } else {
      return this.api
        .get(API_URL + condoid + '/owner/guest/' + guestid)
        .then(response => {
          return response.data
        })
    }
  }

  getPrivateMessages (condoid, withRefs = false, limit = 50) {
    return this.getMessages(condoid, withRefs, undefined, limit, true, false)
  }

  getGlobalMessages (condoid, withRefs = false, limit = 50) {
    return this.getMessages(condoid, withRefs, undefined, limit, false, true)
  }

  getMessages (condoid, withRefs = false, thread = undefined, limit = 50, privatemsg = true, globalmsg = true) {
    if (thread) {
      return this.api
        .get(API_URL + condoid + '/message/' + thread + '?withRefs=' + withRefs + '&limit=' + limit + '&private=' + privatemsg + '&global=' + globalmsg)
        .then(response => {
          return response.data
        })
    } else {
      return this.api
        .get(API_URL + condoid + '/message?withRefs=' + withRefs + '&limit=' + limit + '&private=' + privatemsg + '&global=' + globalmsg)
        .then(response => {
          return response.data
        })
    }
  }

  sendMessage (condoid, message, foruser = undefined) {
    if (foruser) {
      return this.api
        .post(API_URL + condoid + '/message/' + foruser, message)
        .then(response => {
          return response.data
        })
    } else {
      return this.api
        .post(API_URL + condoid + '/message', message)
        .then(response => {
          return response.data
        })
    }
  }

  deleteMessage (condoid, msgid) {
    return this.api
      .delete(API_URL + condoid + '/message/' + msgid)
      .then(response => {
        return response.data
      })
  }

  createAssembly (condoid, assembly) {
    return this.api
      .post(API_URL + condoid + '/meeting/assembly', assembly)
      .then(response => {
        return response.data
      })
  }

  getAssemblies (condoid) {
    return this.api
      .get(API_URL + condoid + '/meeting/assemblies')
      .then(response => {
        return response.data
      })
  }

  updateAssembly (condoid, assemblyid, assembly) {
    return this.api
      .post(API_URL + condoid + '/meeting/assembly/' + assemblyid, assembly)
      .then(response => {
        return response.data
      })
  }

  getAssembly (condoid, assemblyid, withRefs = false) {
    return this.api
      .get(API_URL + condoid + '/meeting/assembly/' + assemblyid + '?withRefs=' + withRefs)
      .then(response => {
        return response.data
      })
  }

  deleteAssembly (condoid, assemblyid) {
    return this.api
      .delete(API_URL + condoid + '/meeting/assembly/' + assemblyid)
      .then(response => {
        return response.data
      })
  }

  getAssemblyByParticipant (condoid, assemblyid, code, withRefs = false) {
    return this.api
      .get(API_URL + condoid + '/meeting/assembly/' + assemblyid + '/participant/' + encodeURIComponent(code) + '?withRefs=' + withRefs)
      .then(response => {
        return response.data
      })
  }

  setAssemblyParticipantVote (condoid, assemblyid, code, vote, agendaindex = undefined) {
    return this.api
      .post(API_URL + condoid + '/meeting/assembly/' + assemblyid + '/participant/' + encodeURIComponent(code) + '/vote' + ((agendaindex !== undefined) ? '/' + agendaindex : ''), vote)
      .then(response => {
        return response.data
      })
  }

  setAssemblyParticipantAttendance (condoid, assemblyid, code, attendance) {
    return this.api
      .post(API_URL + condoid + '/meeting/assembly/' + assemblyid + '/participant/' + encodeURIComponent(code) + '/attendance', attendance)
      .then(response => {
        return response.data
      })
  }

  createAssemblyAgendaItem (condoid, assemblyid, agendaitem) {
    return this.api
      .post(API_URL + condoid + '/meeting/assembly/' + assemblyid + '/agenda/create', agendaitem)
      .then(response => {
        return response.data
      })
  }

  updateAssemblyAgendaItem (condoid, assemblyid, agendaitemid, agendaitem) {
    return this.api
      .put(API_URL + condoid + '/meeting/assembly/' + assemblyid + '/agenda/' + agendaitemid, agendaitem)
      .then(response => {
        return response.data
      })
  }

  deleteAssemblyAgendaItem (condoid, assemblyid, agendaitemid) {
    return this.api
      .delete(API_URL + condoid + '/meeting/assembly/' + assemblyid + '/agenda/' + agendaitemid)
      .then(response => {
        return response.data
      })
  }

  createAccountingExercise (condoid, exercise) {
    return this.api
      .post(API_URL + condoid + '/accounting/exercise', exercise)
      .then(response => {
        return response.data
      })
  }

  getAccountingExercises (condoid) {
    return this.api
      .get(API_URL + condoid + '/accounting/exercises')
      .then(response => {
        return response.data
      })
  }

  getCurrentExercise (condoid) {
    return this.api
      .get(API_URL + condoid + '/accounting/exercise/current')
      .then(response => {
        return response.data
      })
  }

  getAccountingExercise (condoid, exerciseid) {
    return this.api
      .get(API_URL + condoid + '/accounting/exercise/' + exerciseid)
      .then(response => {
        if (response.data.fromdate) {
          response.data.fromdate = new Date(response.data.fromdate).toISOString().split('T')[0]
        }
        if (response.data.todate) {
          response.data.todate = new Date(response.data.todate).toISOString().split('T')[0]
        }
        return response.data
      })
  }

  updateAccountingExercise (condoid, exerciseid, exercise) {
    return this.api
      .put(API_URL + condoid + '/accounting/exercise/' + exerciseid, exercise)
      .then(response => {
        return response.data
      })
  }

  updateAccountingExerciseState (condoid, exerciseid, newstate) {
    return this.api
      .put(API_URL + condoid + '/accounting/exercise/' + exerciseid + '/state', { state: newstate })
      .then(response => {
        return response.data
      })
  }

  deleteAccountingExercise (condoid, exerciseid) {
    return this.api
      .delete(API_URL + condoid + '/accounting/exercise/' + exerciseid)
      .then(response => {
        return response.data
      })
  }

  getAccountingNumbers (condoid, estateid = undefined, region = undefined) {
    let apiurl = API_URL + condoid + '/accounting/numbers'
    if (estateid !== undefined) {
      apiurl += '/' + estateid
    }
    if (region !== undefined) {
      apiurl += '?region=' + region
    }
    return this.api
      .get(apiurl)
      .then(response => {
        return response.data
      })
  }

  getAccountingNumber (condoid, numberid) {
    return this.api
      .get(API_URL + condoid + '/accounting/number/' + numberid)
      .then(response => {
        return response.data
      })
  }

  getAccountingAccounts (condoid, exerciseid, withRefs = false) {
    return this.api
      .get(API_URL + condoid + '/accounting/exercise/' + exerciseid + '/accounts' + '?withRefs=' + withRefs)
      .then(response => {
        return response.data
      })
  }

  getAccountingAccount (condoid, accountid, withRefs = false, withEntries = undefined) {
    let apiurl = API_URL + condoid + '/accounting/account/' + accountid + '?withRefs=' + withRefs
    if (withEntries) {
      apiurl += '&withEntries=' + encodeURIComponent(JSON.stringify(withEntries))
    }
    return this.api
      .get(apiurl)
      .then(response => {
        return response.data
      })
  }

  getAccountingAccountByNumber (condoid, exerciseid, numberid, withRefs = false, withEntries = undefined) {
    let apiurl = API_URL + condoid + '/accounting/exercise/' + exerciseid + '/number/' + numberid + '/account?withRefs=' + withRefs
    if (withEntries) {
      apiurl += '&withEntries=' + encodeURIComponent(JSON.stringify(withEntries))
    }
    return this.api
      .get(apiurl)
      .then(response => {
        return response.data
      })
  }

  createAccountingEntry (condoid, exerciseid, entry) {
    return this.api
      .post(API_URL + condoid + '/accounting/exercise/' + exerciseid + '/entry', entry)
      .then(response => {
        return response.data
      })
  }

  getAccountingEntries (condoid, exerciseid, accountnumber = undefined, fromdate = undefined, todate = undefined, state = undefined, type = undefined, withRefs = false) {
    let apiurl = API_URL + condoid + '/accounting/exercise/' + exerciseid
    if (accountnumber !== undefined) {
      apiurl += '/number/' + accountnumber
    }
    apiurl += '/entries'
    let query = '?withRefs=' + withRefs
    if (fromdate !== undefined) {
      query += '&fromdate=' + fromdate
    }
    if (todate !== undefined) {
      query += '&todate=' + todate
    }
    if (state !== undefined) {
      query += '&state=' + state
    }
    if (type !== undefined) {
      query += '&type=' + state
    }
    return this.api
      .get(apiurl + query)
      .then(response => {
        return response.data
      })
  }

  updateAccountingEntry (condoid, entryid, entry) {
    return this.api
      .put(API_URL + condoid + '/accounting/entry/' + entryid, entry)
      .then(response => {
        return response.data
      })
  }

  updateAccountingEntryState (condoid, entryid, state) {
    return this.api
      .put(API_URL + condoid + '/accounting/entry/' + entryid + '/state', { state: state })
      .then(response => {
        return response.data
      })
  }

  getAccountingEntry (condoid, entryid, withRefs = false) {
    return this.api
      .get(API_URL + condoid + '/accounting/entry/' + entryid + '?withRefs=' + withRefs)
      .then(response => {
        if (response.data.date) {
          response.data.date = new Date(response.data.date).toISOString().split('T')[0]
        }
        return response.data
      })
  }

  deleteAccountingEntry (condoid, entryid) {
    return this.api
      .delete(API_URL + condoid + '/accounting/entry/' + entryid)
      .then(response => {
        return response.data
      })
  }

  getExpenses (condoid, fromdate = undefined, todate = undefined, withRefs = false) {
    let apiurl = API_URL + condoid + '/expenses?withRefs=' + withRefs
    if (fromdate !== undefined) {
      apiurl += '&fromdate=' + fromdate
    }
    if (todate !== undefined) {
      apiurl += '&todate=' + todate
    }
    return this.api
      .get(apiurl)
      .then(response => {
        return response.data
      })
  }

  createExpense (condoid, expense) {
    return this.api
      .post(API_URL + condoid + '/expense', expense)
      .then(response => {
        return response.data
      })
  }

  updateExpense (condoid, expenseid, expense) {
    return this.api
      .put(API_URL + condoid + '/expense/' + expenseid, expense)
      .then(response => {
        return response.data
      })
  }

  getExpense (condoid, expenseid, withRefs = false) {
    return this.api
      .get(API_URL + condoid + '/expense/' + expenseid + '?withRefs=' + withRefs)
      .then(response => {
        if (response.data.fromdate) {
          response.data.fromdate = new Date(response.data.fromdate).toISOString().split('T')[0]
        }
        if (response.data.todate) {
          response.data.todate = new Date(response.data.fromdate).toISOString().split('T')[0]
        }
        return response.data
      })
  }

  deleteExpense (condoid, expenseid) {
    return this.api
      .delete(API_URL + condoid + '/expense/' + expenseid)
      .then(response => {
        return response.data
      })
  }

  getBudgets (condoid, withRefs = false) {
    return this.api
      .get(API_URL + condoid + '/budgets?withRefs=' + withRefs)
      .then(response => {
        return response.data
      })
  }

  createBudget (condoid, budget) {
    return this.api
      .post(API_URL + condoid + '/budget', budget)
      .then(response => {
        return response.data
      })
  }

  updateBudget (condoid, budgetid, budget) {
    return this.api
      .put(API_URL + condoid + '/budget/' + budgetid, budget)
      .then(response => {
        return response.data
      })
  }

  getBudget (condoid, budgetid, withRefs = false) {
    return this.api
      .get(API_URL + condoid + '/budget/' + budgetid + '?withRefs=' + withRefs)
      .then(response => {
        return response.data
      })
  }

  deleteBudget (condoid, budgetid) {
    return this.api
      .delete(API_URL + condoid + '/budget/' + budgetid)
      .then(response => {
        return response.data
      })
  }

  getFundraisings (condoid, withRefs = false) {
    return this.api
      .get(API_URL + condoid + '/fundraisings?withRefs=' + withRefs)
      .then(response => {
        return response.data
      })
  }

  createFundraising (condoid, fundraising) {
    return this.api
      .post(API_URL + condoid + '/fundraising', fundraising)
      .then(response => {
        return response.data
      })
  }

  updateFundraising (condoid, fundraisingid, budget) {
    return this.api
      .put(API_URL + condoid + '/fundraising/' + fundraisingid, budget)
      .then(response => {
        return response.data
      })
  }

  updateFundraisingState (condoid, fundraisingid, state) {
    return this.api
      .put(API_URL + condoid + '/fundraising/' + fundraisingid + '/state', { state: state })
      .then(response => {
        return response.data
      })
  }

  getFundraising (condoid, fundraisingid, withRefs = false) {
    return this.api
      .get(API_URL + condoid + '/fundraising/' + fundraisingid + '?withRefs=' + withRefs)
      .then(response => {
        response.data.splits.forEach(split => {
          if (split.requestdate) {
            split.requestdate = new Date(split.requestdate).toISOString().split('T')[0]
          }
          if (split.duedate) {
            split.duedate = new Date(split.duedate).toISOString().split('T')[0]
          }
        })
        return response.data
      })
  }

  deleteFundraising (condoid, fundraisingid) {
    return this.api
      .delete(API_URL + condoid + '/fundraising/' + fundraisingid)
      .then(response => {
        return response.data
      })
  }
}

export default new CondominiumService()
