const jwt = require('jsonwebtoken');
const config = require('../config.js');
const multer  = require('multer');
const path = require('path');
const fs = require('fs');

var docstorage = multer.diskStorage({
  destination: function (req, file, cb) {
    const dir = path.join(config.upload.directory, req.condo._id.toString());
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir);
    }
    cb(null, dir);
  },
  filename: function (req, file, cb) {
    const allowedTypes = ['application/pdf'];
    if (!allowedTypes.includes(file.mimetype)) {
      return cb(new Error("Incorrect file."), false);
    }
    req.doc = {
      _id: monk.id(),
      filetype: 'pdf'
    }
    cb(null, req.doc._id + '.' + req.doc.filetype);
  }
});
var docupload = multer({
  storage: docstorage,
  limits: {
    fieldSize: config.upload.maxbytes
  }
});

const monk = require('monk');
const users = require('../db/users');
const hoas = require('../db/hoas');
const condominiums = require('../db/condominiums');
const estates = require('../db/estates');
const estatesets = require('../db/estatesets');
const documents = require('../db/documents');

module.exports = function(app) {
  app.get('/', (req, res) => {
    res.json({
        message: 'Syncoop Server'
    });
  });

  function generateAccessToken(user) {
    return jwt.sign(user, config.tokenSecret, { expiresIn: '3600s' });
  }

  function authenticateAccessToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (token == null) return res.sendStatus(401);

    jwt.verify(token, config.tokenSecret, (err, user) => {
      if (err) return res.sendStatus(401);
      req.user = user;
      next();
    });
  }

  app.post('/auth/login', (req, res) => {
    const username = req.body.username.toLowerCase();
    users.authenticate(username, req.body.password).then((user) => {
      if (!user) {
        res.status(401);
        res.json({ error: 'Authentication failed.' });
      } else {
          res.json({
            accessToken: generateAccessToken({
            _id: user._id.toString(),
            username: user.username
          }) });
      }
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/auth/register', (req, res) => {
    users.create(req.body).then((user) => {
        delete user.password;
        res.json(user);
    }).catch((error) => {
        console.log(error);
        res.status(500);
        res.json(error);
    });
  });

  app.get('/user/profile', authenticateAccessToken, (req, res) => {
    users.getByUsernameOrEmail(req.user.username).then((user) => {
      delete user.password;
      res.json(user);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/user/profile', authenticateAccessToken, (req, res) => {
    users.update(req.user.username, req.body).then((user) => {
      delete user.password;
      res.json(user);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/user/password', authenticateAccessToken, (req, res) => {
    users.changePassword(req.user.username, req.body.password, req.body.newpassword).then((updated) => {
      if (!updated) {
        res.status(401);
        res.json({ error: "Authentication failed." });
      } else {
        res.json({ updated: updated });
      }
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/hoa/list', authenticateAccessToken, (req, res) => {
    hoas.getAllByUser(monk.id(req.user._id)).then((hoas) => {
      res.json(hoas);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/hoa/create', authenticateAccessToken, (req, res) => {
    hoas.create(monk.id(req.user._id), req.body).then(async (hoa) => {
      res.json(hoa);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/hoa/:hoaid', authenticateAccessToken, (req, res) => {
    hoas.getById(monk.id(req.params.hoaid)).then((hoa) => {
      delete hoa.owner;
      delete hoa.users;
      res.json(hoa);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  function checkHOAPermissions(req, res, next, permission) {
    return hoas.getById(monk.id(req.params.hoaid)).then((hoa) => {
      if (hoa == null) return res.sendStatus(404);

      let authorized = (hoa.owner.toString() === req.user._id.toString());
      if (!authorized && hoa.users && permission === 'read') {
        hoa.users.forEach((u) => {
          if (u.toString() === req.user._id.toString()) {
            authorized = true;
          }
        });
      }

      if (authorized) {
        req.hoa = hoa;
        next();
      } else {
        return res.sendStatus(401);
      }
    });
  }

  function checkHOAReadPermissions(req, res, next) {
    return checkHOAPermissions(req, res, next, 'read');
  }

  function checkHOAWritePermissions(req, res, next) {
    return checkHOAPermissions(req, res, next, 'write');
  }

  app.get('/hoa/:hoaid/properties', authenticateAccessToken, checkHOAReadPermissions, (req, res) => {
    res.json(req.hoa);
  });

  app.post('/hoa/:hoaid/properties', authenticateAccessToken, checkHOAWritePermissions, (req, res) => {
    hoas.update(monk.id(req.params.hoaid), req.body).then((hoa) => {
      res.json(hoa);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/hoa/:hoaid/condominiums/create', authenticateAccessToken, checkHOAWritePermissions, (req, res) => {
    condominiums.create(monk.id(req.params.hoaid), req.body.condo).then(async (condo) => {
      res.json(condo);

      // Following data creation shouldn't fail but could be silently ignored in case of failure
      if (req.body.estatesets && req.body.estatesets.length > 0) {
        if (req.body.nbestates === undefined) {
          req.body.nbestates = 0;
        }
        const nbestates = req.body.nbestates;
        const step = Math.floor(nbestates / req.body.estatesets.length);
        const laststep = nbestates % req.body.estatesets.length
        let countestates = 0;
        for (let i = 0; i < req.body.estatesets.length; ++i) {
          req.body.estatesets[i].condo = condo._id;
          const estateset = await estatesets.create(req.body.estatesets[i]);
          if (nbestates > 0) {
            let cstep = (i === req.body.estatesets.length - 1 && laststep > 0) ? laststep : step;
            for (let j = 0; j < cstep; ++j) {
              estates.create({
                condo: condo._id,
                estateset: estateset._id,
                type: estates.getDefaultEstateType(estateset.type),
                num: ++countestates,
                area: 0,
                fraction: 0,
                owners: []
              });
            }
          }
        }
      }
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/hoa/:hoaid/condominiums', authenticateAccessToken, checkHOAReadPermissions, (req, res) => {
    condominiums.getAllByHOA(monk.id(req.params.hoaid)).then((condominiums) => {
      res.json(condominiums);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  function checkCondoPermissions(req, res, next, permission) {
    return condominiums.getById(monk.id(req.params.condoid)).then((condo) => {
      if (condo == null) return res.sendStatus(404);

      return hoas.getById(monk.id(condo.hoa)).then((hoa) => {
        let authorized = (hoa.owner.toString() === req.user._id.toString());
        if (!authorized && hoa.users) {
          hoa.users.forEach((u) => {
            if (u.toString() === req.user._id.toString()) {
              authorized = true;
            }
          });
        }

        // Allow all co-owners in read-only
        if (authorized) {
          req.condo = condo;
          next();
        } else {
          if (permission === 'read') {
            return estates.getCurrentlyOwnedEstates(req.user._id, condo._id).then((estates) => {
              if (estates.length > 0) {
                req.hoa = hoa;
                next();
              } else {
                return res.sendStatus(401);
              }
            });
          } else {
            return res.sendStatus(401);
          }
        }
      });
    });
  }

  function checkCondoReadPermissions(req, res, next) {
    return checkCondoPermissions(req, res, next, 'read');
  }

  function checkCondoWritePermissions(req, res, next) {
    return checkCondoPermissions(req, res, next, 'write');
  }

  app.get('/condominium/:condoid/properties', authenticateAccessToken, checkCondoReadPermissions, (req, res) => {
    res.json(req.condo);
  });

  app.post('/condominium/:condoid/properties', authenticateAccessToken, checkCondoWritePermissions, (req, res) => {
    // TODO: allow permissions change
    req.body.users = req.hoa.users;
    condominiums.update(monk.id(req.params.condoid), req.body).then((condo) => {
      res.json(condo);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  async function getEstateExtendedInfo (estate) {
    // TODO: use MongoDb aggregate/lookup instead...
    estate.refs = {};
    estate.refs.balance = 0; // TODO: query accounting here
    if (estate.owners && estate.owners.length > 0) {
      estate.refs.owner = await users.getById(estate.owners[estate.owners.length - 1]).user;
    } else {
      estate.refs.owner = {
        contact: {}
      };
    }
  }

  app.get('/condominium/:condoid/estates', authenticateAccessToken, checkCondoReadPermissions, (req, res) => {
    estates.getAllByCondo(monk.id(req.params.condoid)).then(async (estates) => {
      for (let i = 0; i < estates.length; ++i) {
        await getEstateExtendedInfo(estates[i]);
      }
      res.json(estates);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/condominium/:condoid/estatesets', authenticateAccessToken, checkCondoReadPermissions, (req, res) => {
    estatesets.getAllByCondo(monk.id(req.params.condoid)).then(async (estatesets) => {
      res.json(estatesets);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/condominium/:condoid/estateset/:estatesetid/estates', authenticateAccessToken, checkCondoReadPermissions, (req, res) => {
    estates.getAllByEstateset(monk.id(req.params.condoid), monk.id(req.params.estatesetid)).then(async (estates) => {
      for (let i = 0; i < estates.length; ++i) {
        await getEstateExtendedInfo(estates[i]);
      }
      res.json(estates);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/condominium/:condoid/estateset/:estatesetid', authenticateAccessToken, checkCondoReadPermissions, (req, res) => {
    estatesets.getById(monk.id(req.params.condoid), monk.id(req.params.estatesetid)).then(async (estateset) => {
      if (estateset == null) return res.sendStatus(404);
      res.json(estateset);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/condominium/:condoid/estateset/:estatesetid', authenticateAccessToken, checkCondoWritePermissions, (req, res) => {
    estatesets.update(monk.id(req.params.condoid), monk.id(req.params.estatesetid), req.body).then((estateset) => {
      res.json(estateset);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/condominium/:condoid/estate/:estateid', authenticateAccessToken, checkCondoReadPermissions, (req, res) => {
    estates.getById(monk.id(req.params.condoid), monk.id(req.params.estateid)).then(async (estate) => {
      if (estate == null) return res.sendStatus(404);
      res.json(estate);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/condominium/:condoid/estate/:estateid', authenticateAccessToken, checkCondoWritePermissions, (req, res) => {
    estates.update(monk.id(req.params.condoid), monk.id(req.params.estateid), req.body).then((estate) => {
      res.json(estate);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/condominium/:condoid/documents', authenticateAccessToken, checkCondoReadPermissions, (req, res) => {
    // TODO: add filters support like req.query.year, req.query.category etc...
    documents.getAll(monk.id(req.params.condoid), req.user._id).then(async (docs) => {
      res.json(docs);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/condominium/:condoid/documents/categories', authenticateAccessToken, checkCondoReadPermissions, (req, res) => {
    res.json(config.upload.categories);
  });

  app.post('/condominium/:condoid/documents/upload', authenticateAccessToken, checkCondoWritePermissions, docupload.single('file'), (req, res) => {
    delete req.body.file;
    req.body.filetype = req.doc.filetype;
    documents.create(monk.id(req.params.condoid), req.doc._id, req.body).then(async (doc) => {
      res.json(doc);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/condominium/:condoid/documents/:docid', authenticateAccessToken, checkCondoReadPermissions, (req, res) => {
    documents.getById(monk.id(req.params.condoid), monk.id(req.params.docid)).then(async (doc) => {
      if (doc == null) return res.sendStatus(404);
      res.contentType('application/pdf');
      res.end(fs.readFileSync(path.join(config.upload.directory, doc.condo.toString(), doc._id.toString() + '.' + doc.filetype), 'binary'), 'binary');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });
}
