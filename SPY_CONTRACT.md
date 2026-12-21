# เกมตายสปายฟอล · สัญญาข้อมูล S01

เชื่อม API ห้องแล้วใน S05 ดู[กติกาและคะแนน](SPY_TASKS.md) ประกอบ ใช้ภาพจาก /output/imagegen/spyfall/cropped/ ตามชื่อไฟล์บทบาท รวมถึง spy.png และ card-back.png

## ห้องและข้อมูล

ใช้ POST /api/room แบบ JSON แยกเส้นทางตาม mode ของห้องก่อนเข้าโค้ดไพ่ ห้าม draw/next ใน spy และห้ามคำสั่ง spy ในเกมเดิม

- create ส่ง mode=spy, display=true จอกลางเป็นเจ้าของห้องและมี you=-1 เสมอ join ส่ง code, name ได้รหัสผู้เล่นสาธารณะคงที่ตลอดการเป็นสมาชิก ใช้รหัสนี้เป็น you บนมือถือและอ้างคิวแทนตำแหน่งในรายการ
- create/join ส่ง token ใหม่ให้เจ้าของครั้งเดียว คำขออื่นส่ง action, code, token ตรวจสมาชิกจาก token เท่านั้น state อ่านมุมมองเดิมได้หลังรีเฟรช invite เฉพาะจอกลางทุกช่วง QR มีเพียง URL และ #join=รหัส
- เริ่มห้อง version=1, roundId=0 เพิ่ม version ทุกครั้งที่สถานะเปลี่ยน รวมเข้าออกและหมดเวลา เพิ่ม roundId เมื่อเริ่มรอบใหม่เท่านั้น ยกเลิกแล้วห้ามใช้เลขเดิมซ้ำ ทุกคำสั่งในตารางต้องส่ง version และ roundId ปัจจุบัน ตรวจรอบ สิทธิ์ ช่วงเกมและคิวก่อนเขียนครั้งเดียว
- 409 เมื่อข้อมูลเก่า ให้ดึง state ใหม่ ผู้ยังมีสิทธิ์โหวตจึงลองอีกครั้งได้ 403 เมื่อไม่มีสิทธิ์ 400 เมื่อข้อมูลผิด คืนเฉพาะ error ข้อความทั่วไป ห้ามบันทึก token หรือเฉลยใน log
- S02 ใช้รายการสถานที่ {id,name,jobs:[{id,name}]} รหัสไม่ซ้ำ job id ตรงชื่อไฟล์ภาพก่อน .png ส่ง locations เฉพาะ id,name ครบชุดลำดับเดียวกันทุกจอ สุ่มสถานที่และสายลับหนึ่งคนบนเซิร์ฟเวอร์ แจกอาชีพซ้ำได้เมื่อคนเกิน
- สร้างคำตอบจากฟิลด์ที่อนุญาตเท่านั้น เก็บการแจกจริง บัตรลงเสียง รายชื่อผู้ใช้สิทธิ์ และสถานะก่อนพักไว้บนเซิร์ฟเวอร์ private มีเฉพาะมือถือในรอบระหว่าง playing เท่านั้น canVote หมายถึงมีสิทธิ์และยังไม่ลงเสียง canAccuse หมายถึงกล่าวหาได้ในขณะนี้
- players แสดงสมาชิกปัจจุบันกับคะแนนสะสม active ระบุผู้ร่วมรอบที่กำลังเล่น ล็อกรายชื่อตอนเริ่ม คนเข้าทีหลังรอรอบใหม่ ไม่รวมในคิวหรือฐานเสียง leave ของผู้รอไม่กระทบรอบ ผู้ร่วมรอบออกให้ยกเลิกทันที จอกลางออกให้ปิดห้อง

## การเปลี่ยนสถานะ

phase/stage เริ่ม waiting/null ระหว่างเล่น phase=playing จบที่ finished/revealed เวลาทั้งหมดใช้ Unix มิลลิวินาทีจากเซิร์ฟเวอร์ ส่ง serverNow และ deadline ของช่วงปัจจุบันทุกครั้ง ฟิลด์เวลาและคิวที่ไม่ใช้เป็น null ตรวจหมดเวลาก่อนทุกคำขอรวม state เมื่อถึง deadline ใช้ผลหมดเวลาก่อนคำสั่ง หากเลยหลายช่วงให้ไล่ตามเวลาเดิม

| คำสั่ง | ผู้สั่งและผล |
|---|---|
| start(durationMinutes, voteMinutes) | จอกลางจาก waiting หรือ finished มีสมาชิกอย่างน้อย 3 คน เลือกเวลาเกม 0.5/3/5/8/10/15 นาที ค่าเริ่มต้น 8 และเวลาโหวตรวม 0.1–10 นาที ค่าเริ่มต้น 0.5 แจกบทบาท เข้า playing/preview ส่ง durationMinutes และ voteMinutes โดย deadline กับ askerId เป็น null คงคะแนนกับประวัติ |
| spyStartTimer | เฉพาะจอกลางใน preview เริ่ม asking ครั้งเดียว สุ่ม askerId จากผู้ร่วมรอบเดิม ตั้ง deadline จากเวลาที่รับคำสั่ง ไม่แจกซ้ำ |
| spyAsk(targetId) | askerId ใน asking เลือกผู้ร่วมรอบ ยกเว้นตัวเองและ blockedId ตั้ง answererId เข้า answering |
| spyAnswer | answererId ยืนยันแล้วเป็นผู้ถามใหม่ ตั้ง blockedId เป็นผู้ถามเก่า ล้าง answererId กลับ asking โดยคงเวลา |
| spyAccuse(targetId) | ช่วง asking/answering ใครในรอบก็กล่าวหาคนอื่นได้ครั้งเดียว เก็บเวลาเหลือและคิว เข้า voting |
| spyVote(agree) | true เห็นด้วย, false ไม่เห็นด้วย, null งดออกเสียง ต้องส่งค่าเสมอ ตอบได้ครั้งเดียวใน 30 วินาที ทุกคำตอบรวมใน castCount แต่ต้องเป็น true ครบทุกเสียงจึงผ่าน |
| spyFinalVote(targetId) | ทุกคนในรอบเลือกผู้เล่นอื่นหรือ null เพื่องดออกเสียง ได้คนละครั้งใน finalVote 30 วินาที เก็บบัตรลับบนเซิร์ฟเวอร์ |
| spyGuess(locationId) | สายลับช่วง asking/answering/finalVote เลือกจากรายการได้ครั้งเดียวแล้วเฉลยทันที |
| spyCancel | จอกลางยืนยันยกเลิกระหว่าง playing กลับ waiting ล้างข้อมูลรอบ ไม่เพิ่มคะแนนหรือประวัติ |

เมื่อหมดเวลาถามตอบ เข้า finalVote ตาม voteMinutes ที่จอกลางตั้งไว้ ทุกคนเลือกผู้ต้องสงสัยหรืองดออกเสียงพร้อมกัน หากทุกคนตอบก่อนให้เฉลยทันที นับคะแนนรวม ผู้ได้คะแนนสูงสุดเพียงคนเดียวถูกกล่าวหา ถ้าเป็นสายลับพลเรือนชนะ ถ้าเป็นพลเรือนสายลับชนะ คะแนนเสมอหรือไม่มีคะแนนให้สายลับรอด เมื่อหมดเวลาใช้บัตรที่ส่งแล้วและถือผู้ที่ยังไม่ตอบว่างดออกเสียง

ระหว่าง voting ส่ง vote={accuserId,targetId,castCount,eligibleCount} นับผู้กล่าวหาเป็นเห็นด้วยหนึ่งเสียงแล้ว ตัดผู้ถูกกล่าวหาออก รอครบหรือหมดเวลา เสียงขาดถือว่าไม่เห็นด้วย ถ้าเห็นด้วยทุกเสียงให้เฉลย หากไม่ผ่านให้คืนคิวและตั้ง deadline ใหม่จากเวลาเหลือ ระหว่าง finalVote ส่งเฉพาะจำนวนบัตรแล้วห้ามเปิดว่าใครเลือกใคร

เมื่อเฉลย บันทึก history หนึ่งครั้งต่อ roundId รูปแบบ {roundId,locationId,spyId,winner,reason,points} โดย winner เป็น spy หรือ civilians และ points เป็นแผนที่รหัสผู้เล่นกับแต้มที่เพิ่ม ส่งเฉพาะรอบที่จบแล้วทุกจอ ห้ามเผยบัตรลงเสียง

| reason | แต้มที่เพิ่ม (คนอื่นได้ 0) |
|---|---|
| caught | พลเรือนคนละ 1 ผู้กล่าวหาได้ 2 แทน 1 |
| wrongGuess | พลเรือนคนละ 1 |
| correctGuess หรือ wrongAccusation | สายลับ 4 |
| survived | สายลับ 2 |

## ตัวอย่าง state ในจังหวะเดียวกัน

ย่อ locations เหลือสองแห่งเพื่อให้อ่านง่าย ตัวอย่างทั้งสี่เป็นคำตอบแยกกัน ห้ามรวมส่งในคำขอเดียว

### จอกลาง

```json
{
  "mode": "spy",
  "code": "123456",
  "display": true,
  "version": 9,
  "roundId": 1,
  "phase": "playing",
  "stage": "asking",
  "serverNow": 1800000000000,
  "deadline": 1800000480000,
  "players": [
    {"id":"p1","name":"ฟ้า","score":0,"active":true},
    {"id":"p2","name":"บี","score":0,"active":true},
    {"id":"p3","name":"ต้น","score":0,"active":true},
    {"id":"p4","name":"นก","score":0,"active":false}
  ],
  "locations": [
    {"id":"cafe","name":"คาเฟ่"},
    {"id":"hospital","name":"โรงพยาบาล"}
  ],
  "askerId": "p1",
  "answererId": null,
  "blockedId": null,
  "vote": null,
  "history": [],
  "you": -1
}
```

### พลเรือน

```json
{
  "mode": "spy",
  "code": "123456",
  "display": true,
  "version": 9,
  "roundId": 1,
  "phase": "playing",
  "stage": "asking",
  "serverNow": 1800000000000,
  "deadline": 1800000480000,
  "players": [
    {"id":"p1","name":"ฟ้า","score":0,"active":true},
    {"id":"p2","name":"บี","score":0,"active":true},
    {"id":"p3","name":"ต้น","score":0,"active":true},
    {"id":"p4","name":"นก","score":0,"active":false}
  ],
  "locations": [
    {"id":"cafe","name":"คาเฟ่"},
    {"id":"hospital","name":"โรงพยาบาล"}
  ],
  "askerId": "p1",
  "answererId": null,
  "blockedId": null,
  "vote": null,
  "history": [],
  "you": "p1",
  "private": {
    "role": "civilian",
    "locationId": "cafe",
    "jobId": "cafe-1",
    "job": "บาริสต้า",
    "canAccuse": true,
    "canVote": false
  }
}
```

### สายลับ

```json
{
  "mode": "spy",
  "code": "123456",
  "display": true,
  "version": 9,
  "roundId": 1,
  "phase": "playing",
  "stage": "asking",
  "serverNow": 1800000000000,
  "deadline": 1800000480000,
  "players": [
    {"id":"p1","name":"ฟ้า","score":0,"active":true},
    {"id":"p2","name":"บี","score":0,"active":true},
    {"id":"p3","name":"ต้น","score":0,"active":true},
    {"id":"p4","name":"นก","score":0,"active":false}
  ],
  "locations": [
    {"id":"cafe","name":"คาเฟ่"},
    {"id":"hospital","name":"โรงพยาบาล"}
  ],
  "askerId": "p1",
  "answererId": null,
  "blockedId": null,
  "vote": null,
  "history": [],
  "you": "p2",
  "private": {
    "role": "spy",
    "canAccuse": true,
    "canVote": false
  }
}
```

### ผู้รอ

```json
{
  "mode": "spy",
  "code": "123456",
  "display": true,
  "version": 9,
  "roundId": 1,
  "phase": "playing",
  "stage": "asking",
  "serverNow": 1800000000000,
  "deadline": 1800000480000,
  "players": [
    {"id":"p1","name":"ฟ้า","score":0,"active":true},
    {"id":"p2","name":"บี","score":0,"active":true},
    {"id":"p3","name":"ต้น","score":0,"active":true},
    {"id":"p4","name":"นก","score":0,"active":false}
  ],
  "locations": [
    {"id":"cafe","name":"คาเฟ่"},
    {"id":"hospital","name":"โรงพยาบาล"}
  ],
  "askerId": "p1",
  "answererId": null,
  "blockedId": null,
  "vote": null,
  "history": [],
  "you": "p4"
}
```
