const UserModel = require('../models/UserModel');
const AuditModel = require('../models/AuditModel');
const config = require('../config/env');
const { hashPassword, verifyPassword, signToken } = require('../config/crypto');

function validatePasswordStrength(password) {
  const pwd = String(password || '');
  if (pwd.length < 8) return 'Şifre en az 8 karakter olmalıdır.';
  if (!/[A-Z]/.test(pwd) || !/[a-z]/.test(pwd) || !/[0-9]/.test(pwd)) {
    return 'Şifre en az bir büyük harf, bir küçük harf ve bir rakam içermelidir.';
  }
  return null;
}

const AuthController = {
  /**
   * Uygulama başlangıcında veritabanında kullanıcı var mı (Boş DB mi Demo DB mi?) kontrol eder.
   */
  getStatus(req, res) {
    const userCount = UserModel.count();
    return res.json({
      ok: true,
      needsInitialSetup: userCount === 0,
      hasDefaultSecretsWarning: config.usingDefaultSecrets,
      serverPort: config.port
    });
  },

  /**
   * Boş veritabanı ile ilk açılışta ilk Admin hesabını oluşturur.
   */
  initialSetup(req, res) {
    if (UserModel.count() > 0) {
      return res.status(403).json({
        ok: false,
        error: 'İlk kurulum zaten tamamlanmış. Lütfen mevcut hesabınızla giriş yapın.'
      });
    }

    const { username, email, full_name, password } = req.body || {};
    if (!username || !email || !full_name || !password) {
      return res.status(400).json({ ok: false, error: 'Tüm alanlar zorunludur.' });
    }

    const pwdError = validatePasswordStrength(password);
    if (pwdError) return res.status(400).json({ ok: false, error: pwdError });

    const user = UserModel.create({
      username,
      email,
      full_name,
      password_hash: hashPassword(password),
      role: 'admin',
      is_active: 1
    });

    AuditModel.log({
      user_id: user.id,
      username: user.username,
      action: 'INITIAL_ADMIN_SETUP',
      entity_type: 'users',
      entity_id: user.id,
      details: 'Boş veritabanı üzerinde ilk yönetici hesabı oluşturuldu.',
      ip_address: req.ip
    });

    const token = signToken({ sub: user.id, username: user.username, role: user.role });
    return res.status(201).json({ ok: true, token, user });
  },

  login(req, res) {
    const { identifier, password } = req.body || {};
    if (!identifier || !password) {
      return res.status(400).json({ ok: false, error: 'Kullanıcı adı/e-posta ve şifre gereklidir.' });
    }

    const user = UserModel.findByUsernameOrEmail(identifier);
    if (!user) {
      return res.status(401).json({ ok: false, error: 'Kullanıcı adı veya şifre hatalı.' });
    }

    if (!user.is_active) {
      return res.status(403).json({ ok: false, error: 'Bu kullanıcı hesabı devre dışı bırakılmış.' });
    }

    if (user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
      const minsLeft = Math.ceil((new Date(user.locked_until).getTime() - Date.now()) / 60000);
      return res.status(423).json({
        ok: false,
        error: `Çok fazla hatalı giriş denemesi. Hesap ${minsLeft} dakika boyunca kilitlendi.`
      });
    }

    const valid = verifyPassword(password, user.password_hash);
    if (!valid) {
      const nextAttempts = Number(user.failed_login_attempts || 0) + 1;
      let lockedUntil = null;
      if (nextAttempts >= config.authMaxLoginAttempts) {
        lockedUntil = new Date(Date.now() + config.authLockoutMinutes * 60 * 1000).toISOString();
      }
      UserModel.recordLoginFailure(user.id, nextAttempts, lockedUntil);
      AuditModel.log({
        user_id: user.id,
        username: user.username,
        action: 'LOGIN_FAILED',
        entity_type: 'auth',
        entity_id: user.id,
        details: `Hatalı şifre denemesi (${nextAttempts}/${config.authMaxLoginAttempts})`,
        ip_address: req.ip
      });
      return res.status(401).json({ ok: false, error: 'Kullanıcı adı veya şifre hatalı.' });
    }

    UserModel.recordLoginSuccess(user.id);
    const safeUser = UserModel.findById(user.id);
    const token = signToken({ sub: safeUser.id, username: safeUser.username, role: safeUser.role });

    AuditModel.log({
      user_id: safeUser.id,
      username: safeUser.username,
      action: 'LOGIN_SUCCESS',
      entity_type: 'auth',
      entity_id: safeUser.id,
      details: 'Başarılı oturum açma',
      ip_address: req.ip
    });

    return res.json({ ok: true, token, user: safeUser });
  },

  me(req, res) {
    return res.json({ ok: true, user: req.user });
  },

  changePassword(req, res) {
    const { currentPassword, newPassword } = req.body || {};
    const rawUser = UserModel.findRawById(req.user.id);
    if (!verifyPassword(currentPassword, rawUser.password_hash)) {
      return res.status(400).json({ ok: false, error: 'Mevcut şifreniz doğrulanamadı.' });
    }
    const pwdError = validatePasswordStrength(newPassword);
    if (pwdError) return res.status(400).json({ ok: false, error: pwdError });

    UserModel.updatePassword(req.user.id, hashPassword(newPassword));
    AuditModel.log({
      user_id: req.user.id,
      username: req.user.username,
      action: 'PASSWORD_CHANGED',
      entity_type: 'users',
      entity_id: req.user.id,
      details: 'Kullanıcı şifresini güncelledi.',
      ip_address: req.ip
    });
    return res.json({ ok: true, message: 'Şifreniz güvenle güncellendi.' });
  },

  listUsers(req, res) {
    return res.json({ ok: true, users: UserModel.findAll() });
  },

  createUser(req, res) {
    const { username, email, full_name, password, role = 'editor' } = req.body || {};
    if (!username || !email || !full_name || !password) {
      return res.status(400).json({ ok: false, error: 'Tüm alanlar zorunludur.' });
    }
    if (!['admin', 'editor', 'viewer'].includes(role)) {
      return res.status(400).json({ ok: false, error: 'Geçersiz rol seçimi.' });
    }
    const pwdError = validatePasswordStrength(password);
    if (pwdError) return res.status(400).json({ ok: false, error: pwdError });

    try {
      const created = UserModel.create({
        username,
        email,
        full_name,
        password_hash: hashPassword(password),
        role
      });
      AuditModel.log({
        user_id: req.user.id,
        username: req.user.username,
        action: 'USER_CREATED',
        entity_type: 'users',
        entity_id: created.id,
        details: `Yeni kullanıcı eklendi: ${created.username} (${created.role})`,
        ip_address: req.ip
      });
      return res.status(201).json({ ok: true, user: created });
    } catch (err) {
      return res.status(409).json({ ok: false, error: 'Bu kullanıcı adı veya e-posta zaten kayıtlı.' });
    }
  },

  updateUser(req, res) {
    const id = Number(req.params.id);
    const target = UserModel.findById(id);
    if (!target) return res.status(404).json({ ok: false, error: 'Kullanıcı bulunamadı.' });

    const { role = target.role, is_active = target.is_active, full_name = target.full_name } = req.body || {};
    if (id === req.user.id && (!is_active || role !== 'admin')) {
      return res.status(400).json({ ok: false, error: 'Kendi yönetici yetkinizi veya hesabınızı pasifleştiremezsiniz.' });
    }

    const updated = UserModel.updateRoleAndStatus(id, { role, is_active, full_name });
    AuditModel.log({
      user_id: req.user.id,
      username: req.user.username,
      action: 'USER_UPDATED',
      entity_type: 'users',
      entity_id: id,
      details: `Rol: ${role}, Aktif: ${is_active}`,
      ip_address: req.ip
    });
    return res.json({ ok: true, user: updated });
  },

  deleteUser(req, res) {
    const id = Number(req.params.id);
    if (id === req.user.id) {
      return res.status(400).json({ ok: false, error: 'Kendi hesabınızı silemezsiniz.' });
    }
    const ok = UserModel.delete(id);
    if (!ok) return res.status(404).json({ ok: false, error: 'Kullanıcı bulunamadı.' });
    AuditModel.log({
      user_id: req.user.id,
      username: req.user.username,
      action: 'USER_DELETED',
      entity_type: 'users',
      entity_id: id,
      details: 'Kullanıcı silindi.',
      ip_address: req.ip
    });
    return res.json({ ok: true });
  }
};

module.exports = AuthController;
