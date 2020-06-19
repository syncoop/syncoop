const jwt = require('jsonwebtoken');
const config = require('../config.js');

const monk = require('monk');
const users = require('../db/users');
const hoas = require('../db/hoas');
const estates = require('../db/estates');
const estatesets = require('../db/estatesets');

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
      /*estates.getCurrentlyOwnedEstates(req.user._id).then((estates) => {

      });*/
      res.json(hoas);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/hoa/create', authenticateAccessToken, (req, res) => {
    hoas.create(monk.id(req.user._id), req.body.hoa).then(async (hoa) => {
      res.json(hoa);

      // Following data creation shouldn't failed but could be silently ignored in case of failure
      if (req.body.estatesets && req.body.estatesets.length > 0) {
        if (req.body.nbestates === undefined) {
          req.body.nbestates = 0;
        }
        const nbestates = req.body.nbestates;
        const step = Math.floor(nbestates / req.body.estatesets.length);
        const laststep = nbestates % req.body.estatesets.length
        let countestates = 0;
        for (let i = 0; i < req.body.estatesets.length; ++i) {
          req.body.estatesets[i].hoa = hoa._id;
          const estateset = await estatesets.create(req.body.estatesets[i]);
          if (nbestates > 0) {
            let cstep = (i === req.body.estatesets.length - 1 && laststep > 0) ? laststep : step;
            for (let j = 0; j < cstep; ++j) {
              estates.create({
                hoa: hoa._id,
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

  function checkHOAPermissions(req, res, next, permission) {
    return hoas.getById(monk.id(req.params.hoaid)).then((hoa) => {
      if (hoa == null) return res.sendStatus(404);

      let authorized = false;
      hoa.users.forEach((u) => {
        if (u.user.toString() === req.user._id.toString()) {
          if (u.role === 'manager') {
            authorized = true;
          } else if (u.role === 'viewer' && permission === 'read') {
            authorized = true;
          }
        }
      });

      // Allow all co-owners in read-only
      if (authorized) {
        req.hoa = hoa;
        next();
      } else {
        if (permission === 'read') {
          return estates.getCurrentlyOwnedEstates(req.user._id, hoa._id).then((estates) => {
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
    // TODO: allow permissions change
    req.body.users = req.hoa.users;
    hoas.update(monk.id(req.params.hoaid), req.body).then((hoa) => {
      res.json(hoa);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/hoa/:hoaid/estates', authenticateAccessToken, checkHOAReadPermissions, (req, res) => {
    estates.getAllByHOA(monk.id(req.params.hoaid)).then(async (estates) => {
      for (let i = 0; i < estates.length; ++i) {
        // TODO: use MongoDb aggregate/lookup instead...
        estates[i].refs = {};
        estates[i].refs.balance = 0; // TODO: query accounting here
        if (estates[i].owners && estates[i].owners.length > 0) {
          estates[i].refs.owner = await users.getById(estates[i].owners[estates[i].owners.length - 1]).user;
        } else {
          estates[i].refs.owner = {
            contact: {}
          };
        }
      }

      res.json(estates);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });
}
