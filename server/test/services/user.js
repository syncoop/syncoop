const expect = require('chai').expect;
const Container = require("typedi").Container;
import UserService from '../../services/UserService';
import AutoExternalContactService from '../../services/AutoExternalContactService';

before(function () {
  const users = new UserService(Container);
  Container.set('user', users);
  Container.set('externalcontact', new AutoExternalContactService(Container));

  // Be sure we are on TEST environment
  if (process.env.ENVIRONMENT === 'test') {
    return users.removeAll();
  }
});

describe('Users', function () {
  it ('Should register a new user', function(done) {
    Container.get('user').create({
      username: 'test1',
      password: 'test',
      contact: {
        firstname: 'Test',
        lastname: 'Test',
        email: 'test1@test.com'
      },
      language: 'en'
    }).then(() => {
      done();
    }).catch((err) => {
      done(err);
    });
  });

  it ('Shouldn\'t register twice the same username', function(done) {
    Container.get('user').create({
      username: 'test1',
      password: 'test',
      contact: {
        firstname: 'test2',
        lastname: 'Test2',
        email: 'test2@test.com'
      },
      language: 'en'
    }).then(() => {
      done('User registered twice whereas it should have been refused.');
    }).catch((err) => {
      if (err.code === 11000) {
        done();
      } else {
        done(err);
      }
    });
  });

  it ('Shouldn\'t register twice the same user email', function(done) {
    Container.get('user').create({
      username: 'test3',
      password: 'test',
      contact: {
        firstname: 'test3',
        lastname: 'Test3',
        email: 'test1@test.com'
      },
      language: 'en'
    }).then(() => {
      done('User registered twice whereas it should have been refused.');
    }).catch((err) => {
      if (err.code === 11000) {
        done();
      } else {
        done(err);
      }
    });
  });

  it ('Should retrieve user using username', function(done) {
    Container.get('user').getByUsernameOrEmail('test1').then((user) => {
      if (user) {
        done();
      } else {
        done('Cannot retrieve user');
      }
    }).catch((err) => {
      done(err);
    });
  });

  it ('Should update the user', function(done) {
    Container.get('user').update('test1', {
      contact: {
        firstname: 'Test bis',
        lastname: 'Test bis',
        email: 'test1@test.com'
      }
    }).then(() => {
      done();
    }).catch((err) => {
      done(err);
    });
  });
});
