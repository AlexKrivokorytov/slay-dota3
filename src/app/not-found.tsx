import Link from 'next/link';

export default function NotFound() {
  return <div className="page-wrap page-wrap-narrow text-center">
    <h1 className="page-title">Такой страницы нет</h1>
    <p className="page-lede" style={{ margin: '14px auto 28px' }}>Проверьте ссылку или вернитесь на главную.</p>
    <Link className="button" href="/">На главную</Link>
  </div>;
}
