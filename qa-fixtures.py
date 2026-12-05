from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.cidfonts import UnicodeCIDFont
from pypdf import PdfReader, PdfWriter

base = Path(__file__).parent / 'qa' / 'fixture'
docs = base / 'PDF 文档'
docs.mkdir(parents=True, exist_ok=True)
pdfmetrics.registerFont(UnicodeCIDFont('STSong-Light'))
c = canvas.Canvas(str(docs / '两页中文预览.pdf'), pagesize=(595, 842))
for page, color in [(1, (0.2, 0.55, 0.75)), (2, (0.6, 0.35, 0.75))]:
    c.setFillColorRGB(*color)
    c.rect(35, 610, 525, 180, fill=1, stroke=0)
    c.setFillColorRGB(1, 1, 1)
    c.setFont('STSong-Light', 28)
    c.drawString(60, 715, '本地 PDF 预览测试')
    c.setFont('Helvetica', 22)
    c.drawString(60, 655, f'PAGE {page} / 2')
    c.setFillColorRGB(0.1, 0.2, 0.3)
    c.setFont('STSong-Light', 18)
    c.drawString(45, 550, '检查中文、翻页、缩放和页面比例。')
    c.drawString(45, 505, '原文件保持完整，预览在本机运行。')
    c.showPage()
c.save()
writer = PdfWriter()
writer.append(PdfReader(str(docs / '两页中文预览.pdf')))
writer.encrypt('viewer-test')
with open(docs / '加密测试.pdf', 'wb') as output:
    writer.write(output)
(docs / '损坏测试.pdf').write_text('%PDF-1.7\nDamaged fixture', encoding='utf-8')
for i in range(44):
    folder = base / f'图片目录 {i+1:02d}'
    folder.mkdir(exist_ok=True)
    (folder / '预览.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240"><rect width="320" height="240" fill="hsl({i*15},45%,35%)"/><text x="30" y="130" fill="white" font-size="48">{i+1:02d}</text></svg>', encoding='utf-8')
print('Created 2-page Chinese PDF, encrypted PDF, damaged PDF, and 44 image folders.')
