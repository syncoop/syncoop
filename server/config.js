module.exports = {
  tokenSecret: '00112233445566778899AABBCCDDEEFF00112233445566778899AABBCCDDEEFF00112233445566778899AABBCCDDEEFF00112233445566778899AABBCCDDEEFF',
  email: {
    enabled: true,
    from: 'noreply@syncoop.org'
  },
  upload: {
    directory: 'uploads/',
    maxbytes: 10485760, // 10MB
    categories: ['contracts','condominium_rules','sketches','immatriculation','diagnostics', 'general_assemblies']
  }
}
