import config from '../config'
import BaseService from './BaseService'
import { download } from '@/utils/download'

const API_URL = config.VITE_API_BASE + '/condominium/'

class CondominiumService extends BaseService {
  constructor () {
    super(API_URL)
  }

  preparation ({ condo, _id }, data) {
    const path = condo + '/meeting/assembly/' + _id + '/preparation'
    return (data ? this.api.post(path, data) : this.api.get(path)).then(this.returnResponse)
  }

  updateLiveAssembly (path, data) {
    return this.api.post(path, data).then(this.returnResponse)
  }

  getCondo (condoid, withRefs = false) {
    return this.api
      .get(API_URL + condoid + '/properties?withRefs=' + withRefs.toString())
      .then(this.returnResponse)
  }

  getAll () {
    return this.api
      .get(API_URL + 'list')
      .then(this.returnResponse)
  }

  setSharing (condoid, shared) {
    return this.api
      .put(API_URL + condoid + '/sharing', { shared })
      .then(this.returnResponse)
  }

  updateCondo (condoid, condo) {
    return this.api
      .post(API_URL + condoid + '/properties', condo)
      .then(this.returnResponse)
  }

  deleteCondo (condoid) {
    return this.api
      .delete(API_URL + condoid)
      .then(this.returnResponse)
  }

  getEstates (condoid, estatesetid = undefined, principalsOnly = false, owner = undefined, withRentals = false) {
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
      if (withRentals) apiurl += '&withRentals=true'
    }

    return this.api
      .get(apiurl)
      .then(this.returnResponse)
  }

  getEstatesets (condoid) {
    return this.api
      .get(API_URL + condoid + '/estatesets')
      .then(this.returnResponse)
  }

  createEstateset (condoid, estateset) {
    return this.api
      .post(API_URL + condoid + '/estateset', estateset)
      .then(this.returnResponse)
  }

  getEstateset (condoid, estatesetid) {
    return this.api
      .get(API_URL + condoid + '/estateset/' + estatesetid)
      .then(this.returnResponse)
  }

  updateEstateset (condoid, estatesetid, estateset) {
    return this.api
      .post(API_URL + condoid + '/estateset/' + estatesetid, estateset)
      .then(this.returnResponse)
  }

  deleteEstateset (condoid, estatesetid) {
    return this.api
      .delete(API_URL + condoid + '/estateset/' + estatesetid)
      .then(this.returnResponse)
  }

  getEstate (condoid, estateid, withRefs = false) {
    return this.api
      .get(API_URL + condoid + '/estate/' + estateid + '?withRefs=' + withRefs.toString())
      .then(this.returnResponse)
  }

  createEstate (condoid, estate) {
    return this.api
      .post(API_URL + condoid + '/estate', estate)
      .then(this.returnResponse)
  }

  updateEstate (condoid, estateid, estate) {
    return this.api
      .post(API_URL + condoid + '/estate/' + estateid, estate)
      .then(this.returnResponse)
  }

  setEstateGroup (condoid, ids, unlink, confirmGuests) {
    return this.api.put(API_URL + condoid + '/estates/group', { ids, unlink, confirmGuests }).then(this.returnResponse)
  }

  updateEstateShares (condoid, estates, total) {
    return this.api
      .put(API_URL + condoid + '/estates/shares', { estates, total })
      .then(this.returnResponse)
  }

  saveJointOwners (condoid, estateid, values) {
    return this.api
      .put(API_URL + condoid + '/estate/' + estateid + '/joint', values)
      .then(this.returnResponse)
  }

  changeEstateOwner (condoid, estateid, estate) {
    return this.api
      .post(API_URL + condoid + '/estate/' + estateid + '/owner', estate)
      .then(this.returnResponse)
  }

  deleteEstate (condoid, estateid) {
    return this.api
      .delete(API_URL + condoid + '/estate/' + estateid)
      .then(this.returnResponse)
  }

  getDocuments (condoid) {
    return this.api
      .get(API_URL + condoid + '/document')
      .then(this.returnResponse)
  }

  uploadDocument (condoid, formData) {
    return this.api
      .post(API_URL + condoid + '/document/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      })
      .then(this.returnResponse)
  }

  getDocument (condoid, docid) {
    return this.api
      .get(API_URL + condoid + '/document/' + docid)
      .then(this.returnResponse)
  }

  async signCopy (condoid, file, { provider, test }) {
    const url = API_URL + condoid + '/document/' + file._id + '/pdfsign/' + provider
    try {
      const { data } = await this.api.post(url, { test }, { responseType: 'arraybuffer' })
      download(file.name.replace(/\.pdf$/i, '') + (test ? '-test' : '') + '-signed.pdf', data, 'application/pdf')
    } catch (error) {
      if (error.response?.data instanceof ArrayBuffer) {
        const text = new TextDecoder().decode(error.response.data)
        try { error.response.data = JSON.parse(text) } catch { error.response.data = text }
      }
      throw error
    }
  }

  async saveDocument (condoid, file) {
    const extension = '.' + file.filetype
    const filename = file.name.toLowerCase().endsWith(extension) ? file.name : file.name + extension
    download(filename, await this.downloadDocument(condoid, file._id), 'application/octet-stream')
  }

  downloadDocument (condoid, docid) {
    return this.api
      .get(API_URL + condoid + '/document/' + docid + '/download', {
        responseType: 'arraybuffer'
      })
      .then(this.returnResponse)
  }

  deleteDocument (condoid, docid) {
    return this.api
      .delete(API_URL + condoid + '/document/' + docid)
      .then(this.returnResponse)
  }

  getDocumentsCategories (condoid) {
    return this.api
      .get(API_URL + condoid + '/document/categories')
      .then(this.returnResponse)
  }

  getOwnerDetails (condoid, userid, guestid) {
    if (userid) {
      return this.api
        .get(API_URL + condoid + '/owner/user/' + userid)
        .then(this.returnResponse)
    } else {
      return this.api
        .get(API_URL + condoid + '/owner/guest/' + guestid)
        .then(this.returnResponse)
    }
  }

  conversations (condoid, privateOnly, before, filters) {
    return this.api.get(API_URL + condoid + '/message', {
      params: { threads: true, global: !privateOnly, private: privateOnly, before, ...filters }
    }).then(this.returnResponse)
  }

  conversation (condoid, thread, before) {
    return this.api.get(API_URL + condoid + '/message/' + encodeURIComponent(thread), {
      params: { conversation: true, before }
    }).then(this.returnResponse)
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
        .then(this.returnResponse)
    } else {
      return this.api
        .get(API_URL + condoid + '/message?withRefs=' + withRefs + '&limit=' + limit + '&private=' + privatemsg + '&global=' + globalmsg)
        .then(this.returnResponse)
    }
  }

  sendMessage (condoid, message, foruser, file) {
    const path = API_URL + condoid + '/message' + (foruser ? '/' + foruser : '')
    if (!file) return this.api.post(path, message).then(this.returnResponse)
    const data = new FormData()
    for (const [key, value] of Object.entries(message)) data.append(key, value)
    data.append('file', file)
    return this.api.post(path, data, { headers: { 'Content-Type': 'multipart/form-data' } }).then(this.returnResponse)
  }

  markMessage (row, state) {
    return this.api.put(API_URL + row.condo + '/message/' + row._id + '/state', { state }).then(this.returnResponse)
  }

  async messageAttachment (row) {
    const { data } = await this.api.get(API_URL + row.condo + '/message/' + row._id + '/attachment', { responseType: 'blob' })
    download('document.' + row.attachment, data, 'application/octet-stream')
  }

  deleteMessage (condoid, msgid) {
    return this.api
      .delete(API_URL + condoid + '/message/' + msgid)
      .then(this.returnResponse)
  }

  /** Public details of the association which manages the condominium. */
  getCondoHOA (condoid) {
    return this.api
      .get(API_URL + condoid + '/hoa')
      .then(this.returnResponse)
  }

  getAssemblyTemplates (condoid) {
    return this.api.get(API_URL + condoid + '/meeting/templates').then(this.returnResponse)
  }

  createAssembly (condoid, assembly, createfrom = 'blank') {
    return this.api
      .post(API_URL + condoid + '/meeting/assembly?createfrom=' + createfrom, assembly)
      .then(this.returnResponse)
  }

  getAssemblies (condoid) {
    return this.api
      .get(API_URL + condoid + '/meeting/assemblies')
      .then(this.returnResponse)
  }

  updateAssembly (condoid, assemblyid, assembly) {
    return this.api
      .post(API_URL + condoid + '/meeting/assembly/' + assemblyid, assembly)
      .then(this.returnResponse)
  }

  updateAssemblyState (condoid, assemblyid, state) {
    return this.api
      .put(API_URL + condoid + '/meeting/assembly/' + assemblyid + '/state', { state: state })
      .then(this.returnResponse)
  }

  assemblyContracts (condoid, assemblyid, selected = false) {
    return this.api.get(API_URL + condoid + '/meeting/assembly/' + assemblyid + (selected ? '/contract' : '/contracts')).then(this.returnResponse)
  }

  getAssembly (condoid, assemblyid, withRefs = false) {
    return this.api
      .get(API_URL + condoid + '/meeting/assembly/' + assemblyid + '?withRefs=' + withRefs)
      .then(this.returnResponse)
  }

  deleteAssembly (condoid, assemblyid) {
    return this.api
      .delete(API_URL + condoid + '/meeting/assembly/' + assemblyid)
      .then(this.returnResponse)
  }

  getAssemblyByParticipant (condoid, assemblyid, code, withRefs = false) {
    return this.api
      .get(API_URL + condoid + '/meeting/assembly/' + assemblyid + '/participant/' + encodeURIComponent(code) + '?withRefs=' + withRefs)
      .then(this.returnResponse)
  }

  setAssemblyParticipantVote (condoid, assemblyid, code, vote, agendaitemid) {
    return this.api
      .post(API_URL + condoid + '/meeting/assembly/' + assemblyid + '/participant/' + encodeURIComponent(code) + '/vote/' + agendaitemid, { vote: vote })
      .then(this.returnResponse)
  }

  confirmAssemblyParticipantVotes (condoid, assemblyid, code) {
    return this.api
      .post(API_URL + condoid + '/meeting/assembly/' + assemblyid + '/participant/' + encodeURIComponent(code) + '/vote')
      .then(this.returnResponse)
  }

  startAssemblySecondVote (condoid, assemblyid, agendaitemid) {
    return this.api
      .post(API_URL + condoid + '/meeting/assembly/' + assemblyid + '/agenda/' + agendaitemid + '/secondvote')
      .then(this.returnResponse)
  }

  generateAssemblyMinutes (condoid, assemblyid, bureau) {
    return this.api
      .post(API_URL + condoid + '/meeting/assembly/' + assemblyid + '/minutes', bureau)
      .then(this.returnResponse)
  }

  generateAssemblyConvocation (condoid, assemblyid, values) {
    return this.api
      .post(API_URL + condoid + '/meeting/assembly/' + assemblyid + '/convocation', values)
      .then(this.returnResponse)
  }

  generateAssemblyAttendanceSheet (condoid, assemblyid) {
    return this.api
      .post(API_URL + condoid + '/meeting/assembly/' + assemblyid + '/attendancesheet')
      .then(this.returnResponse)
  }

  /** Send again their link to the representative of a participant. */
  sendAssemblyLink (condoid, assemblyid, code) {
    return this.api
      .post(API_URL + condoid + '/meeting/assembly/' + assemblyid + '/participant/' + encodeURIComponent(code) + '/link')
      .then(this.returnResponse)
  }

  /** Votes by owner, null to remove one. */
  updateAssemblyAgendaItemVotes (condoid, assemblyid, agendaitemid, votes) {
    return this.api
      .put(API_URL + condoid + '/meeting/assembly/' + assemblyid + '/agenda/' + agendaitemid + '/votes', { votes })
      .then(this.returnResponse)
  }

  setAssemblyParticipantAttendance (condoid, assemblyid, code, attendance) {
    return this.api
      .post(API_URL + condoid + '/meeting/assembly/' + assemblyid + '/participant/' + encodeURIComponent(code) + '/attendance', attendance)
      .then(this.returnResponse)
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
      .then(this.returnResponse)
  }

  deleteAssemblyAgendaItem (condoid, assemblyid, agendaitemid) {
    return this.api
      .delete(API_URL + condoid + '/meeting/assembly/' + assemblyid + '/agenda/' + agendaitemid)
      .then(this.returnResponse)
  }

  getTasks (condoid) {
    return this.api
      .get(API_URL + condoid + '/tasks')
      .then(this.returnResponse)
  }

  createTask (condoid, task) {
    return this.api
      .post(API_URL + condoid + '/task', task)
      .then(this.returnResponse)
  }

  updateTask (condoid, taskid, task) {
    return this.api
      .put(API_URL + condoid + '/task/' + taskid, task)
      .then(this.returnResponse)
  }

  deleteTask (condoid, taskid) {
    return this.api
      .delete(API_URL + condoid + '/task/' + taskid)
      .then(this.returnResponse)
  }

  createAccountingExercise (condoid, exercise) {
    return this.api
      .post(API_URL + condoid + '/accounting/exercise', exercise)
      .then(this.returnResponse)
  }

  getAccountingExercises (condoid) {
    return this.api
      .get(API_URL + condoid + '/accounting/exercises')
      .then(this.returnResponse)
  }

  getCurrentExercise (condoid) {
    return this.api
      .get(API_URL + condoid + '/accounting/exercise/current')
      .then(this.returnResponse)
  }

  getFecHistory (condoid) {
    return this.api.get(API_URL + condoid + '/accounting/fec').then(this.returnResponse)
  }

  importFec (condoid, files, options, apply) {
    const body = new FormData()
    files.forEach(file => body.append('files', file))
    body.append('options', JSON.stringify(options))
    return this.api.post(API_URL + condoid + '/accounting/fec/' + (apply ? 'import' : 'preview'), body, {
      headers: { 'Content-Type': 'multipart/form-data' }
    }).then(this.returnResponse)
  }

  async downloadOriginalFec (condoid, item) {
    const response = await this.api.get(API_URL + condoid + '/accounting/fec/' + item.exercise + '/original', { responseType: 'blob' })
    download(item.filename, response.data, 'application/octet-stream')
  }

  getEntriesFile (condoid, exerciseid) {
    return this.api.get(API_URL + condoid + '/accounting/exercise/' + exerciseid + '/fec?validate=true').then(this.returnResponse)
  }

  getAccountingExercise (condoid, exerciseid) {
    return this.api
      .get(API_URL + condoid + '/accounting/exercise/' + exerciseid)
      .then(this.returnResponse).then((data) => {
        if (data.fromdate) {
          data.fromdate = new Date(data.fromdate).toISOString().split('T')[0]
        }
        if (data.todate) {
          data.todate = new Date(data.todate).toISOString().split('T')[0]
        }
        return data
      })
  }

  updateAccountingExercise (condoid, exerciseid, exercise) {
    return this.api
      .put(API_URL + condoid + '/accounting/exercise/' + exerciseid, exercise)
      .then(this.returnResponse)
  }

  updateAccountingExerciseState (condoid, exerciseid, newstate) {
    return this.api
      .put(API_URL + condoid + '/accounting/exercise/' + exerciseid + '/state', { state: newstate })
      .then(this.returnResponse)
  }

  deleteAccountingExercise (condoid, exerciseid) {
    return this.api
      .delete(API_URL + condoid + '/accounting/exercise/' + exerciseid)
      .then(this.returnResponse)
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
      .then(this.returnResponse)
  }

  getAccountingNumber (condoid, numberid) {
    return this.api
      .get(API_URL + condoid + '/accounting/number/' + numberid)
      .then(this.returnResponse)
  }

  getAccountingAccounts (condoid, exerciseid, withRefs = false) {
    return this.api
      .get(API_URL + condoid + '/accounting/exercise/' + exerciseid + '/accounts' + '?withRefs=' + withRefs)
      .then(this.returnResponse)
  }

  getAccountingAccount (condoid, accountid, withRefs = false, withEntries = undefined) {
    let apiurl = API_URL + condoid + '/accounting/account/' + accountid + '?withRefs=' + withRefs
    if (withEntries) {
      apiurl += '&withEntries=' + encodeURIComponent(JSON.stringify(withEntries))
    }
    return this.api
      .get(apiurl)
      .then(this.returnResponse)
  }

  getAccountingAccountByNumber (condoid, exerciseid, numberid, withRefs = false, withEntries = undefined) {
    let apiurl = API_URL + condoid + '/accounting/exercise/' + exerciseid + '/number/' + numberid + '/account?withRefs=' + withRefs
    if (withEntries) {
      apiurl += '&withEntries=' + encodeURIComponent(JSON.stringify(withEntries))
    }
    return this.api
      .get(apiurl)
      .then(this.returnResponse)
  }

  createAccountingEntry (condoid, exerciseid, entry) {
    return this.api
      .post(API_URL + condoid + '/accounting/exercise/' + exerciseid + '/entry', entry)
      .then(this.returnResponse)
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
      .then(this.returnResponse)
  }

  updateAccountingEntry (condoid, entryid, entry) {
    return this.api
      .put(API_URL + condoid + '/accounting/entry/' + entryid, entry)
      .then(this.returnResponse)
  }

  updateAccountingEntryState (condoid, entryid, state) {
    return this.api
      .put(API_URL + condoid + '/accounting/entry/' + entryid + '/state', { state: state })
      .then(this.returnResponse)
  }

  getAccountingEntry (condoid, entryid, withRefs = false) {
    return this.api
      .get(API_URL + condoid + '/accounting/entry/' + entryid + '?withRefs=' + withRefs)
      .then(this.returnResponse).then(data => {
        if (data.date) {
          data.date = new Date(data.date).toISOString().split('T')[0]
        }
        return data
      })
  }

  deleteAccountingEntry (condoid, entryid) {
    return this.api
      .delete(API_URL + condoid + '/accounting/entry/' + entryid)
      .then(this.returnResponse)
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
      .then(this.returnResponse)
  }

  createExpense (condoid, expense) {
    return this.api
      .post(API_URL + condoid + '/expense', expense)
      .then(this.returnResponse)
  }

  updateExpense (condoid, expenseid, expense) {
    return this.api
      .put(API_URL + condoid + '/expense/' + expenseid, expense)
      .then(this.returnResponse)
  }

  getExpense (condoid, expenseid, withRefs = false) {
    return this.api
      .get(API_URL + condoid + '/expense/' + expenseid + '?withRefs=' + withRefs)
      .then(this.returnResponse).then(data => {
        if (data.fromdate) {
          data.fromdate = new Date(data.fromdate).toISOString().split('T')[0]
        }
        if (data.todate) {
          data.todate = new Date(data.todate).toISOString().split('T')[0]
        }
        return data
      })
  }

  deleteExpense (condoid, expenseid) {
    return this.api
      .delete(API_URL + condoid + '/expense/' + expenseid)
      .then(this.returnResponse)
  }

  getBudgets (condoid, withRefs = false) {
    return this.api
      .get(API_URL + condoid + '/budgets?withRefs=' + withRefs)
      .then(this.returnResponse)
  }

  finishWorks (condoid, budgetid) {
    return this.api
      .put(API_URL + condoid + '/budget/' + budgetid + '/finish')
      .then(this.returnResponse)
  }

  getStatements (condoid, exerciseid) {
    return this.api
      .get(API_URL + condoid + '/accounting/exercise/' + exerciseid + '/statements')
      .then(this.returnResponse)
  }

  generateStatements (condoid, exerciseid) {
    return this.api
      .post(API_URL + condoid + '/accounting/exercise/' + exerciseid + '/statements')
      .then(this.returnResponse)
  }

  saveVotedBudget (condoid, year, lines) {
    return this.api
      .put(API_URL + condoid + '/accounting/voted/' + year, { lines })
      .then(this.returnResponse)
  }

  createBudget (condoid, budget) {
    return this.api
      .post(API_URL + condoid + '/budget', budget)
      .then(this.returnResponse)
  }

  updateBudget (condoid, budgetid, budget) {
    return this.api
      .put(API_URL + condoid + '/budget/' + budgetid, budget)
      .then(this.returnResponse)
  }

  getBudget (condoid, budgetid, withRefs = false) {
    return this.api
      .get(API_URL + condoid + '/budget/' + budgetid + '?withRefs=' + withRefs)
      .then(this.returnResponse)
  }

  deleteBudget (condoid, budgetid) {
    return this.api
      .delete(API_URL + condoid + '/budget/' + budgetid)
      .then(this.returnResponse)
  }

  getFundraisings (condoid, withRefs = false) {
    return this.api
      .get(API_URL + condoid + '/fundraisings?withRefs=' + withRefs)
      .then(this.returnResponse)
  }

  createFundraising (condoid, fundraising) {
    return this.api
      .post(API_URL + condoid + '/fundraising', fundraising)
      .then(this.returnResponse)
  }

  updateFundraising (condoid, fundraisingid, budget) {
    return this.api
      .put(API_URL + condoid + '/fundraising/' + fundraisingid, budget)
      .then(this.returnResponse)
  }

  notificationCopies (condo, email, remove) {
    return this.api({ url: API_URL + condo + '/copies' + (remove ? '/' + remove : ''), method: remove ? 'delete' : email ? 'post' : 'get', data: email ? { email } : undefined }).then(this.returnResponse)
  }

  sendFundraising (condoid, fundraisingid, index) {
    return this.api
      .post(API_URL + condoid + '/fundraising/' + fundraisingid + '/send', { index })
      .then(this.returnResponse)
  }

  updateFundraisingState (condoid, fundraisingid, state) {
    return this.api
      .put(API_URL + condoid + '/fundraising/' + fundraisingid + '/state', { state: state })
      .then(this.returnResponse)
  }

  getFundraising (condoid, fundraisingid, withRefs = false) {
    return this.api
      .get(API_URL + condoid + '/fundraising/' + fundraisingid + '?withRefs=' + withRefs)
      .then(this.returnResponse).then(data => {
        data.splits.forEach(split => {
          if (split.requestdate) {
            split.requestdate = new Date(split.requestdate).toISOString().split('T')[0]
          }
          if (split.duedate) {
            split.duedate = new Date(split.duedate).toISOString().split('T')[0]
          }
        })
        return data
      })
  }

  deleteFundraising (condoid, fundraisingid) {
    return this.api
      .delete(API_URL + condoid + '/fundraising/' + fundraisingid)
      .then(this.returnResponse)
  }
}

export default new CondominiumService()
