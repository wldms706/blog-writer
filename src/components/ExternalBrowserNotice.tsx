'use client';

import { useState } from 'react';

// 자동으로 바깥 브라우저를 열 수 없을 때(아이폰 인스타그램 등) 보여주는 안내
export default function ExternalBrowserNotice() {
  const [copied, setCopied] = useState(false);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div role="alert" className="mt-3 rounded-2xl bg-yellow-300/15 p-4 text-sm text-yellow-100">
      <p className="font-bold">이 화면에서는 구글 로그인이 막혀 있어요</p>
      <p className="mt-1 text-xs leading-relaxed text-yellow-100/80">
        오른쪽 위 <b>⋯</b> 메뉴에서 <b>&quot;Safari로 열기&quot;</b> 또는 <b>&quot;외부 브라우저로 열기&quot;</b>를 누른 뒤 다시 로그인해주세요.
        카카오로 가입하셨다면 카카오 로그인은 여기서도 돼요.
      </p>
      <button
        type="button"
        onClick={copyLink}
        className="mt-3 rounded-full bg-white px-4 py-2 text-xs font-bold text-black"
      >
        {copied ? '복사됨! 사파리·크롬에 붙여넣기 하세요' : '주소 복사하기'}
      </button>
    </div>
  );
}
