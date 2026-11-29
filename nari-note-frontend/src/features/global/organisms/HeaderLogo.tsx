import Image from 'next/image';
import Link from 'next/link';


export function HeaderLogo() {
  return (
    <Link
      href="/"
      className="flex items-center gap-2 md:gap-2.5 text-white hover:opacity-80 transition-opacity md:absolute md:left-4"
      style={{ fontFamily: 'serif' }}
    >
      <Image
        src="/narinote_icon_circle.png"
        alt=""
        width={28}
        height={28}
        className="w-[26px] h-[26px] md:w-7 md:h-7"
      />
      <span className="flex flex-col leading-[1.1]">
        <span className="text-base md:text-[17px] font-bold tracking-[0.06em]">なりノート</span>
        <span className="text-[9px] md:text-[10px] tracking-[0.08em] text-brand-primary-light/75">
          将棋ブログ投稿サイト
        </span>
      </span>
    </Link>
  );
}
