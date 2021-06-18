const expect = require('chai').expect;
const Container = require("typedi").Container;
import UserService from '../services/UserService';

describe('Users', function () {
  const users = new UserService(Container);
  it ('Should register a new user', function() {
    users.create({
      username: 'test1',
      password: 'test',
      contact: {
        email: 'test1@test.com'
      },
      language: 'en'
    });
  });
});
