import { ForgotPasswordUseCase } from './ForgotPasswordUseCase';
import { LoginUseCase } from './LoginUseCase';
import { LogoutUseCase } from './LogoutUseCase';
import { RegisterUseCase } from './RegisterUseCase';
import { RestoreSessionUseCase } from './RestoreSessionUseCase';
import type { AuthRepository } from '../repositories/AuthRepository';

describe('Authentication use cases', () => {
  const authRepository = {
    signIn: jest.fn(),
    signUp: jest.fn(),
    verifySignUpOtp: jest.fn(),
    resendSignUpOtp: jest.fn(),
    sendPasswordResetCode: jest.fn(),
    verifyResetOtp: jest.fn(),
    resetPassword: jest.fn(),
    signOut: jest.fn(),
    restoreSession: jest.fn(),
  } as unknown as AuthRepository;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('normalizes login email and rejects missing credentials before calling the repository', async () => {
    authRepository.signIn = jest.fn().mockResolvedValue({ user: { id: 'user-1' }, session: {} });
    const login = new LoginUseCase(authRepository);

    await login.execute('  USER@Example.COM ', 'password');
    expect(authRepository.signIn).toHaveBeenCalledWith('user@example.com', 'password');
    await expect(login.execute('  ', 'password')).rejects.toThrow('Email không được để trống');
    await expect(login.execute('user@example.com', '')).rejects.toThrow('Mật khẩu không được để trống');
    expect(authRepository.signIn).toHaveBeenCalledTimes(1);
  });

  it('normalizes registration fields and enforces required values and minimum password length', async () => {
    authRepository.signUp = jest.fn().mockResolvedValue({ user: { id: 'user-1' }, session: null });
    const register = new RegisterUseCase(authRepository);

    await register.execute({
      email: '  USER@Example.COM ',
      password: 'password8',
      fullName: '  Pet Owner  ',
      phone: '',
    });

    expect(authRepository.signUp).toHaveBeenCalledWith({
      email: 'user@example.com',
      password: 'password8',
      fullName: 'Pet Owner',
      phone: '',
    });
    await expect(register.execute({ email: 'x', password: '1234567', fullName: 'A', phone: '' }))
      .rejects.toThrow('Mật khẩu phải có ít nhất 8 ký tự');
    await expect(register.execute({ email: 'x', password: '12345678', fullName: ' ', phone: '' }))
      .rejects.toThrow('Họ và tên không được để trống');
    expect(authRepository.signUp).toHaveBeenCalledTimes(1);
  });

  it('validates and normalizes signup OTP before verification', async () => {
    authRepository.verifySignUpOtp = jest.fn().mockResolvedValue({ user: { id: 'user-1' }, session: {} });
    const register = new RegisterUseCase(authRepository);

    await register.verifyOtp(' USER@example.com ', '123456');
    expect(authRepository.verifySignUpOtp).toHaveBeenCalledWith('user@example.com', '123456');
    await expect(register.verifyOtp('user@example.com', '12345')).rejects.toThrow('Mã OTP phải có đúng 6 chữ số');
    await expect(register.verifyOtp('user@example.com', '12ab56')).rejects.toThrow('Mã OTP phải có đúng 6 chữ số');
    expect(authRepository.verifySignUpOtp).toHaveBeenCalledTimes(1);
  });

  it('resends signup OTP using a normalized email', async () => {
    const register = new RegisterUseCase(authRepository);
    await register.resendOtp(' USER@example.com ');
    expect(authRepository.resendSignUpOtp).toHaveBeenCalledWith('user@example.com');
  });

  it('validates and normalizes password recovery requests', async () => {
    const forgotPassword = new ForgotPasswordUseCase(authRepository);

    await forgotPassword.sendCode(' USER@example.com ');
    expect(authRepository.sendPasswordResetCode).toHaveBeenCalledWith('user@example.com');
    await expect(forgotPassword.sendCode(' ')).rejects.toThrow('Email không được để trống');

    await forgotPassword.verifyOtp(' USER@example.com ', '123456');
    expect(authRepository.verifyResetOtp).toHaveBeenCalledWith('user@example.com', '123456');
    await expect(forgotPassword.verifyOtp('user@example.com', '123')).rejects.toThrow('Mã xác nhận phải có 6 chữ số');
    await expect(forgotPassword.verifyOtp('user@example.com', '12ab56'))
      .rejects.toThrow('Mã xác nhận phải có 6 chữ số');
    await expect(forgotPassword.verifyOtp(' ', '123456')).rejects.toThrow('Email không được để trống');

    await forgotPassword.resetPassword(' USER@example.com ', 'password8');
    expect(authRepository.resetPassword).toHaveBeenCalledWith('user@example.com', 'password8');
    await expect(forgotPassword.resetPassword('user@example.com', 'short')).rejects.toThrow(
      'Mật khẩu mới phải có ít nhất 8 ký tự',
    );
  });

  it('delegates session restoration and logout to the repository', async () => {
    authRepository.restoreSession = jest.fn().mockResolvedValue(null);
    authRepository.signOut = jest.fn().mockResolvedValue(undefined);

    await expect(new RestoreSessionUseCase(authRepository).execute()).resolves.toBeNull();
    await expect(new LogoutUseCase(authRepository).execute()).resolves.toBeUndefined();
    expect(authRepository.restoreSession).toHaveBeenCalledTimes(1);
    expect(authRepository.signOut).toHaveBeenCalledTimes(1);
  });
});
