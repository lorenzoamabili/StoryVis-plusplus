import { View } from './utils/types';

import * as AMI from 'ami.js';
import * as THREE from 'three';
import { EventEmitter } from '@angular/core';
import { Settings } from './utils/settings';

export class AMIRenderer {
    protected _initialized = false;
    public settings = Settings.getInstance(this);
    public _canvas = this.settings._canvas; // to avoid circular dependency

    protected _color = 0x121212;
    protected _targetID = 1;

    protected _domElement: HTMLElement;
    protected _domID: string;
    protected _renderer: THREE.WebGLRenderer;
    protected _camera: any;
    protected _controls: any;
    protected _scene: THREE.Scene;
    protected _light: THREE.Light;
    protected _oldRenderer: any;
    protected _localizerHelper: AMI.HelpersLocalizer;
    protected _localizerScene: THREE.Scene;

    public _sliceOrientation: string;
    protected _sliceColor: number;

    protected _stackHelper: AMI.HelpersStack;

    private _boundOnScroll: (e: any) => void;
    private _boundOnShiftClick: (e: MouseEvent) => void;
    private _boundOnAltClick: (e: MouseEvent) => void;
    private _listenersAdded = false;

    constructor(view: View) {

        this._domID = view.domId;
        this._domElement = document.getElementById(this._domID);
    }

    public get camera() {
        return this._camera;
    }

    public get controls() {
        return this._controls;
    }

    public get scene(): THREE.Scene {
        return this._scene;
    }

    public get domElement(): HTMLElement {
        return this._domElement;
    }

    public get stackHelper(): AMI.HelpersStack {
        return this._stackHelper;
    }

    public get localizerHelper(): AMI.HelpersLocalizer {
        return this._localizerHelper;
    }

    public get renderer() {
        return this._renderer;
    }

    public get oldRenderer() {
        return this._oldRenderer;
    }

    addEventListeners() {
        if (this._listenersAdded) { return; }
        this._listenersAdded = true;
        this._boundOnScroll = this.onScroll.bind(this);
        this._boundOnShiftClick = this.onShiftClick.bind(this);
        this._boundOnAltClick = this.onAltClick.bind(this);
        this._controls.addEventListener('mousewheel', this._boundOnScroll);
        this._controls.addEventListener('OnScroll', this._boundOnScroll);
        this.domElement.addEventListener('click', this._boundOnShiftClick);
        this.domElement.addEventListener('click', this._boundOnAltClick);
    }

    removeEventListeners() {
        if (!this._listenersAdded) { return; }
        this._controls.removeEventListener('mousewheel', this._boundOnScroll);
        this._controls.removeEventListener('OnScroll', this._boundOnScroll);
        this.domElement.removeEventListener('click', this._boundOnShiftClick);
        this.domElement.removeEventListener('click', this._boundOnAltClick);
        this._listenersAdded = false;
    }


    protected onScroll(event) {
        if (this._initialized) {
            this._canvas.onAxialChanged();
            this._canvas.onCoronalChanged();
            this._canvas.onSagittalChanged();
            this._canvas.onMulti1Changed();
            this._canvas.onMulti2Changed();
        }
    }

    // Frame capture on Alt+Click is handled once, at the host level, by
    // BrainvisCanvasComponent.onHostClick — it's gated on datacomicsOpen and
    // covers every panel id (including multiplePlanes sub-views). This method
    // used to *also* call slideDeck.onAdd() independently, which — since the
    // click bubbles from here up to the host listener — added every captured
    // frame twice. Kept as a hook for subclasses that still call super().
    protected onAltClick(event) {
    }

    protected onShiftClick(event) {
        if (event.shiftKey) {
            if (this._initialized) {
                this._canvas.displayOneView(this._domID);
            }
        }
    }

    protected onDoubleClick(event) {
        if (this._initialized) {
            const canvas = event.target.parentElement;
            const mouse = {
                x: ((event.clientX - canvas.offsetLeft) / canvas.clientWidth) * 2 - 1,
                y: -((event.clientY - canvas.offsetTop) / canvas.clientHeight) * 2 + 1,
            };

            const raycaster = new THREE.Raycaster();
            raycaster.setFromCamera(mouse, this._camera);

            const intersects = raycaster.intersectObjects(this._scene.children, true);

            if (intersects.length > 0) {
                const ijk = AMI.UtilsCore.worldToData(this._stackHelper.stack.lps2IJK, intersects[0].point);
                this._canvas.adjustLocalizersOnDoubleClick(ijk);
            }
        }
    }
}
