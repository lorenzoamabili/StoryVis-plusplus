import { AfterViewInit, Component, ElementRef, HostListener, Input, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { first } from 'rxjs/operators';
import { BrainvisCanvasComponent } from '../brainvis-canvas/brainvis-canvas.component';
import { ProvenanceService, UserService, SessionService } from '../../shared/_services';
import { Provenance, Story, TextReport } from '../../shared/_models';
import { MatSelectChange } from '@angular/material/select';
import { MatDialog } from '@angular/material/dialog';
import { Settings } from '../brainvis-canvas/utils/settings';
import { TutorialService } from '../tutorial/tutorial.service';
import { BookmarkService } from '../../shared/_services/bookmark.service';
import { BookmarkLabelDialogComponent } from '../bookmark-label-dialog/bookmark-label-dialog.component';
import { SessionStateService } from '../../shared/_services/session-state.service';
import { KeyboardShortcutsDialogComponent } from '../keyboard-shortcuts-dialog/keyboard-shortcuts-dialog.component';
import { ConfirmDialogComponent } from '../confirm-dialog/confirm-dialog.component';

@Component({
  selector: 'app-menu-bar',
  templateUrl: './menu-bar.component.html',
  styleUrls: ['./menu-bar.component.css']
})
export class MenuBarComponent implements OnInit, AfterViewInit, OnDestroy {
  @Input() canvas: BrainvisCanvasComponent;
  @Input() canvasComparison: any;
  @Input() IDcreator: string;
  @Input() studyStarted: boolean;
  @ViewChild('toolbarRow') toolbarRow: ElementRef<HTMLElement>;
  @ViewChild('fileInput') fileInputRef: ElementRef<HTMLInputElement>;
  public now: string;
  public settings = Settings.getInstance(this);
  private _clockInterval: any;
  public canScrollLeft = false;
  public canScrollRight = false;

  graphs: Provenance[] = [];
  stories: Story[] = [];
  textReports: TextReport[] = [];

  public dataSources = [
    { name: 'Chest CT',  url: 'https://rawcdn.githack.com/lorenzoamabili/DICOMdata/1596c8cf93a5505166375daf67c9d450e0f3bbda/data/prova1.nii.gz' },
    { name: 'Brain MRI', url: 'https://rawcdn.githack.com/VisualStorytelling/data/94dd382a51958824eb6bf4cf529f5b7bce383f99/fnndsc/adi_brain.nii.gz' },
    { name: 'Upload file…', url: '__upload__' },
    { name: 'Custom URL…', url: '__custom__' }
  ];

  /** dataSources minus the action-trigger entries ('__upload__', '__custom__') — actual loadable datasets only. */
  get realDataSources() { return this.dataSources.filter(d => !d.url.startsWith('__')); }

  public selectedDataUrl: string = this.dataSources[0].url;
  private _lastLoadedUrl: string = this.dataSources[0].url;
  private _lastPresetUrl: string = this.dataSources[0].url;
  public customUrl: string = '';
  public showCustomInput: boolean = false;
  public saving = false;
  private _lastObjectUrl: string | null = null;

  constructor(
    public userService: UserService,
    public provenance: ProvenanceService,
    public sessionService: SessionService,
    public tutorialService: TutorialService,
    public bookmarkService: BookmarkService,
    private dialog: MatDialog,
    private sessionState: SessionStateService,
  ) {
    this._loadSavedData();
  }

  private _loadSavedData() {
    const id = this.sessionService.getId();
    this.userService.getAllGraphs(id).pipe(first()).subscribe(
      graphs => { this.graphs = graphs; },
      err => { console.warn('getAllGraphs failed', err); }
    );
    this.userService.getAllStories(id).pipe(first()).subscribe(
      stories => { this.stories = stories; },
      err => { console.warn('getAllStories failed', err); }
    );
    this.userService.getAllTextReports(id).pipe(first()).subscribe(
      textReports => { this.textReports = textReports; },
      err => { console.warn('getAllTextReports failed', err); }
    );
  }

  load() { this._loadSavedData(); }

  loadGraph(graph: any) {
    // The list row has `serializedGraph` stripped (excluded from getAll for payload
    // size) — fetch the full document by id before handing it to loadGraph().
    const id = graph._id || graph.id;
    this.userService.getByIdGraphs(id).pipe(first()).subscribe(
      full => this.provenance.loadGraph(full),
      err => console.warn('getByIdGraphs failed', err)
    );
  }
  loadStory(story: any) { this.provenance.loadStory(story); }

  private _doLoad(url: string) {
    const ds = this.dataSources.find(d => d.url === url);
    if (ds) { this.sessionState.setDataset(ds.name); }
    if (this.canvas) { this.canvas.loadData(url); }
    this._lastLoadedUrl = url;
  }

  private _confirmSwitchDialog(): import('rxjs').Observable<any> {
    return this.dialog.open(ConfirmDialogComponent, {
      width: '380px',
      data: {
        title: 'Switch dataset?',
        message: 'Switching dataset will reset the analysis history and story deck. This cannot be undone.',
        confirm: 'Switch',
        cancel: 'Cancel',
      }
    }).afterClosed();
  }

  private _hasHistory(): boolean {
    const graph = this.provenance.graph;
    return graph && Object.keys((graph as any).nodes || {}).length > 1;
  }

  private _loadWithConfirm(url: string, onConfirm: () => void, onRevert?: () => void) {
    if (this._hasHistory()) {
      this._confirmSwitchDialog().subscribe(ok => {
        if (ok) { this._doLoad(url); onConfirm(); }
        else if (onRevert) { onRevert(); }
      });
    } else {
      this._doLoad(url);
      onConfirm();
    }
  }

  onDataSourceChange(change: MatSelectChange) {
    const url: string = change.value;
    if (url === '__custom__') { this.showCustomInput = true; return; }
    if (url === '__upload__') {
      // Not a real selection — revert the dropdown and open the native file picker instead.
      this.selectedDataUrl = this._lastPresetUrl;
      this.fileInputRef?.nativeElement.click();
      return;
    }
    this.showCustomInput = false;
    const prevPresetUrl = this._lastPresetUrl;
    // Revert the select's displayed value synchronously, in the same tick as the
    // click, so it never visibly commits to the new dataset before the switch is
    // confirmed — only re-applied in the onConfirm callback below.
    this.selectedDataUrl = prevPresetUrl;
    this._loadWithConfirm(url,
      () => { this._lastPresetUrl = url; this.selectedDataUrl = url; },
      () => {}
    );
  }

  /** Local file upload (client-side only — no backend persistence of the raw dataset). */
  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files && input.files[0];
    input.value = ''; // allow re-selecting the same file later
    if (!file) { return; }

    const objectUrl = URL.createObjectURL(file);
    this._loadWithConfirm(objectUrl,
      () => {
        if (this._lastObjectUrl) { URL.revokeObjectURL(this._lastObjectUrl); }
        this._lastObjectUrl = objectUrl;
        this.sessionState.setDataset(file.name);
      },
      () => { URL.revokeObjectURL(objectUrl); }
    );
  }

  loadCustomUrl() {
    const url = this.customUrl.trim();
    if (!url) { return; }
    this._loadWithConfirm(url, () => { this.showCustomInput = false; });
  }

  public wlSettings = [
    { name: 'head - brain', width: '80', center: '40' },
    { name: 'head - subdural', width: '200', center: '100' },
    { name: 'head - stroke', width: '40', center: '40' },
    { name: 'head - temporal bones', width: '2800', center: '600' },
    { name: 'head - soft tissues', width: '400', center: '60' },
    { name: 'chest - lungs', width: '1500', center: '600' },
    { name: 'chest - mediastinum', width: '350', center: '50' },
    { name: 'abdomen - liver', width: '400', center: '50' },
    { name: 'abdomen - soft tissues', width: '150', center: '30' },
    { name: 'spine - bone', width: '250', center: '50' },
    { name: 'spine - soft tissues', width: '1800', center: '400' }
  ];

  ngOnInit() {
    // Sync selector to whichever URL canvas auto-loads based on studyStarted
    this.selectedDataUrl = this.studyStarted
      ? this.dataSources[0].url   // Chest CT 1 (study mode)
      : (this.dataSources.length > 1 ? this.dataSources[1].url : this.dataSources[0].url);
    this._lastLoadedUrl = this.selectedDataUrl;
    this._lastPresetUrl = this.selectedDataUrl;

    const numFormat = (i: number) => ('0' + i).slice(-2);
    this._clockInterval = setInterval(() => {
      const date = new Date();
      this.now = `${numFormat(date.getHours())}:${numFormat(date.getMinutes())}`;
    }, 1000);
  }

  ngAfterViewInit() {
    this._updateScrollFades();
  }

  @HostListener('window:resize')
  onWindowResize() {
    this._updateScrollFades();
  }

  onToolbarScroll() {
    this._updateScrollFades();
  }

  private _updateScrollFades() {
    const el = this.toolbarRow?.nativeElement;
    if (!el) { return; }
    this.canScrollLeft = el.scrollLeft > 1;
    this.canScrollRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
  }

  ngOnDestroy() {
    clearInterval(this._clockInterval);
    if (this._lastObjectUrl) { URL.revokeObjectURL(this._lastObjectUrl); }
  }

  startTutorial() { this.tutorialService.startMain(); }

  openShortcuts() {
    this.dialog.open(KeyboardShortcutsDialogComponent, { width: '520px', autoFocus: false });
  }

  bookmarkCurrent(isPhase = false) {
    const g = this.provenance.graph;
    if (!g || !g.current) { return; }
    const nodeId = (g.current as any).id;
    if (!nodeId) { return; }
    const count = this.bookmarkService.getAll();
    const defaultLabel = isPhase
      ? `Phase ${count.filter(b => b.isPhase).length + 1}`
      : `State ${count.length + 1}`;
    this.dialog.open(BookmarkLabelDialogComponent, {
      data: { isPhase, defaultLabel },
      width: '360px',
      autoFocus: true,
    }).afterClosed().subscribe(label => {
      if (label) { this.bookmarkService.add(nodeId, label, isPhase); }
    });
  }

  saveSession() {
    const id = this.IDcreator;
    this.saving = true;
    this.provenance.saveGraphStudy(id);
    this.provenance.saveStoryStudy(id);
    this.provenance.saveTextReportStudy(id);
    // saving flag cleared after 2s — longer than typical network round-trip
    setTimeout(() => { this.saving = false; }, 2000);
  }
}
