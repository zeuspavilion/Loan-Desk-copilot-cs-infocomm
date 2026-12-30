"""Bound multipart bytes before the framework buffers uploaded files."""
from starlette.responses import JSONResponse

class RequestLimit:
    def __init__(self, app, maximum=4_100_000):
        self.app=app
        self.maximum=maximum

    async def __call__(self,scope,receive,send):
        if scope["type"]!="http" or scope["method"]!="POST":
            return await self.app(scope,receive,send)
        parts=bytearray()
        while True:
            msg=await receive()
            if msg["type"]=="http.disconnect": return
            chunk=msg.get("body",b"")
            if len(parts)+len(chunk)>self.maximum:
                return await JSONResponse({"detail":"Request exceeds upload limit"},413)(scope,receive,send)
            parts.extend(chunk)
            if not msg.get("more_body"):break
        delivered=False
        async def replay():
            nonlocal delivered
            if delivered:return await receive()
            delivered=True
            return {"type":"http.request","body":bytes(parts),"more_body":False}
        await self.app(scope,replay,send)
