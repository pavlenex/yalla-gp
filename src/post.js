import * as T from 'three'
const vertexShader = 'varying vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}'
const pass = (fragmentShader, uniforms) =>
  new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false })
// Bloom at quarter and eighth size, then one full-size grade. Alpha blending happens in linear light.
export class Post {
  constructor(renderer) {
    this.renderer = renderer
    const target = (samples = 0) =>
      new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples, depthBuffer: samples > 0 })
    this.frame = target(4)
    this.near = [target(), target()]
    this.far = [target(), target()]
    this.bright = pass(
      'varying vec2 uv0;uniform sampler2D map;uniform vec2 px;void main(){vec3 c=vec3(0.);' +
        'for(int i=0;i<4;i++){vec2 o=vec2(i%2==0?-1.:1.,i<2?-1.:1.);c+=min(texture2D(map,uv0+o*px).rgb,vec3(4.));}' +
        'c*=.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.85,1.7,l),1.);}',
      { map: { value: null }, px: { value: new T.Vector2() } },
    )
    this.blur = pass(
      'varying vec2 uv0;uniform sampler2D map;uniform vec2 px;void main(){' +
        'vec3 c=texture2D(map,uv0).rgb*.227;' +
        'c+=(texture2D(map,uv0+px*1.385).rgb+texture2D(map,uv0-px*1.385).rgb)*.316;' +
        'c+=(texture2D(map,uv0+px*3.231).rgb+texture2D(map,uv0-px*3.231).rgb)*.0703;gl_FragColor=vec4(c,1.);}',
      { map: { value: null }, px: { value: new T.Vector2() } },
    )
    this.grade = pass(
      `varying vec2 uv0;uniform sampler2D map,near,far;uniform float rush;
      void main(){
        vec2 d=uv0-vec2(.5,.54);float edge=smoothstep(.18,.75,length(d));
        vec3 c=texture2D(map,uv0).rgb;
        if(rush>.01){
          vec2 o=d*edge*rush*.013;vec3 s=c;
          for(int i=1;i<6;i++)s+=texture2D(map,uv0-o*float(i)).rgb;
          c=s/6.;
        }
        c+=texture2D(near,uv0).rgb*.42+texture2D(far,uv0).rgb*.5;
        // Keep midtones as painted and roll highlights off instead of clipping them.
        c=mix(c,.7+.3*(1.-exp(-(c-.7)/.3)),step(.7,c));
        float l=dot(c,vec3(.2126,.7152,.0722));
        c=max(vec3(0.),mix(vec3(l),c,1.1));
        c=mix(c*vec3(.95,.985,1.06),c*vec3(1.025,1.,.975),smoothstep(.02,.5,l));
        c=linearToOutputTexel(vec4(c,1.)).rgb;
        c=mix(c,c*c*(3.-2.*c),.16);
        gl_FragColor=vec4(c,1.);
      }`,
      { map: { value: null }, near: { value: null }, far: { value: null }, rush: { value: 0 } },
    )
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2), this.grade)
    this.quad.frustumCulled = false
    this.camera = new T.Camera()
    this.size = new T.Vector2()
  }
  resize() {
    const { x, y } = this.renderer.getDrawingBufferSize(this.size)
    this.frame.setSize(x, y)
    for (const t of this.near) t.setSize(Math.max(1, x >> 2), Math.max(1, y >> 2))
    for (const t of this.far) t.setSize(Math.max(1, x >> 3), Math.max(1, y >> 3))
  }
  draw(material, target) {
    this.quad.material = material
    this.renderer.setRenderTarget(target)
    this.renderer.render(this.quad, this.camera)
  }
  soften([a, b]) {
    const { map, px } = this.blur.uniforms
    map.value = a.texture
    px.value.set(1 / a.width, 0)
    this.draw(this.blur, b)
    map.value = b.texture
    px.value.set(0, 1 / a.height)
    this.draw(this.blur, a)
  }
  render(scene, camera, rush) {
    const { renderer, frame, near, far, bright, grade } = this
    renderer.setRenderTarget(frame)
    renderer.render(scene, camera)
    // The passes below reuse this frame, so the shadow map must not be drawn again.
    const shadows = renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate = false
    bright.uniforms.map.value = frame.texture
    bright.uniforms.px.value.set(1 / frame.width, 1 / frame.height)
    this.draw(bright, near[0])
    this.soften(near)
    this.blur.uniforms.map.value = near[0].texture
    this.blur.uniforms.px.value.set(1 / near[0].width, 0)
    this.draw(this.blur, far[0])
    this.soften(far)
    this.soften(far)
    Object.assign(grade.uniforms.map, { value: frame.texture })
    Object.assign(grade.uniforms.near, { value: near[0].texture })
    Object.assign(grade.uniforms.far, { value: far[0].texture })
    grade.uniforms.rush.value = rush
    this.draw(grade, null)
    renderer.shadowMap.autoUpdate = shadows
  }
}
