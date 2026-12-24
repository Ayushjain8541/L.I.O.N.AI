import type { Category } from '../disclosure/observe';

export function categoryNames(categories: Category[], zh: boolean) {
  const labels = zh ? {
    address: '送货地址', phone: '电话号码', email: '电子邮箱', otp: '一次性验证码',
    'bank-account': '银行账号', 'bank-code': '银行验证码', 'bank-password': '网银密码',
  } : {
    address: 'Delivery address', phone: 'Phone number', email: 'Email address', otp: 'One-time code',
    'bank-account': 'Bank account number', 'bank-code': 'Banking code', 'bank-password': 'Banking password',
  };
  return categories.map(c => labels[c]).join(zh ? '、' : ' · ');
}
